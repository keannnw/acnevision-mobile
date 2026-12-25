from datetime import date, datetime, timezone
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.dependencies import get_current_admin, get_current_user
from app.core.model_telemetry import ModelTelemetry, model_telemetry
from app.main import app
from app.models.classification_model import ClassificationResult
from app.models.detection_model import inference_engine
from app.models.scan_db import scan_repository


def _jpeg_bytes() -> bytes:
    output = BytesIO()
    Image.new("RGB", (48, 32), color=(128, 128, 128)).save(output, format="JPEG")
    return output.getvalue()


class FakeClassifier:
    name = "MobileNetV4-Conv-Medium"
    version = "protein-acne-3"
    device = "cpu"

    def predict(self, image):
        return ClassificationResult(
            severity="moderate",
            confidence=0.84,
            probabilities={
                "mild": 0.08,
                "moderate": 0.84,
                "severe": 0.06,
                "very_severe": 0.02,
            },
            is_low_confidence=False,
        )


def test_model_telemetry_summarizes_detection_and_classification():
    telemetry = ModelTelemetry()
    day1 = datetime(2026, 12, 10, 10, 0, tzinfo=timezone.utc)
    day2 = datetime(2026, 12, 11, 10, 0, tzinfo=timezone.utc)

    telemetry.record(
        endpoint="detect",
        detection_ms=10.0,
        total_ms=10.0,
        lesion_count=0,
        timestamp=day1,
    )
    telemetry.record(
        endpoint="analyze",
        detection_ms=20.0,
        classification_ms=40.0,
        total_ms=65.0,
        lesion_count=3,
        severity="mild",
        confidence=0.9,
        is_low_confidence=False,
        timestamp=day1,
    )
    telemetry.record(
        endpoint="classify",
        classification_ms=80.0,
        total_ms=80.0,
        severity="severe",
        confidence=0.5,
        is_low_confidence=True,
        timestamp=day2,
    )
    telemetry.record(
        endpoint="detect",
        detection_ms=30.0,
        total_ms=30.0,
        is_error=True,
        timestamp=day2,
    )

    result = telemetry.summarize(date(2026, 12, 10), date(2026, 12, 11), "day")
    summary = result["summary"]

    assert summary["requests"] == 4
    assert summary["detection_inferences"] == 3
    assert summary["classification_inferences"] == 2
    assert summary["avg_detection_ms"] == 20.0
    assert summary["p95_detection_ms"] == 29.0
    assert summary["avg_classification_ms"] == 60.0
    assert summary["p95_classification_ms"] == 78.0
    assert summary["avg_total_ms"] == 46.25
    assert summary["error_rate"] == 0.25
    assert summary["no_lesion_rate"] == 0.5
    assert summary["low_confidence_rate"] == 0.5

    dist = {item["severity"]: item for item in result["severity_distribution"]}
    assert dist["mild"]["scan_count"] == 1
    assert dist["mild"]["avg_confidence"] == 0.9
    assert dist["severe"]["scan_count"] == 1
    assert dist["severe"]["low_conf_rate"] == 1.0
    assert dist["moderate"]["scan_count"] == 0

    assert len(result["series"]) == 2
    assert result["series"][0]["period"] == "2026-12-10"
    assert result["series"][0]["avg_detection_ms"] == 15.0
    assert result["series"][0]["avg_classification_ms"] == 40.0
    assert result["series"][1]["period"] == "2026-12-11"
    assert result["series"][1]["avg_classification_ms"] == 80.0


@pytest.fixture
def admin_and_user_client():
    original_overrides = app.dependency_overrides.copy()
    app.dependency_overrides[get_current_user] = lambda: {"sub": "telemetry-user", "id": "telemetry-user"}
    app.dependency_overrides[get_current_admin] = lambda: {"sub": "telemetry-admin", "id": "telemetry-admin", "role": "admin"}
    app.state.limiter.clear()
    model_telemetry.clear()
    with TestClient(app) as client:
        yield client
    model_telemetry.clear()
    app.state.limiter.clear()
    app.dependency_overrides.clear()
    app.dependency_overrides.update(original_overrides)


def test_admin_model_stats_reflects_live_detect_classify_and_analyze(
    admin_and_user_client, monkeypatch
):
    monkeypatch.setattr(inference_engine, "model", object())
    monkeypatch.setattr(
        inference_engine,
        "predict",
        lambda image, use_sahi=False: {
            "raw_boxes": [[1.0, 2.0, 10.0, 12.0]],
            "norm_boxes": [[0.1, 0.1, 0.3, 0.3]],
            "confidences": [0.91],
            "labels": ["Jerawat"],
            "count": 1,
        },
    )
    monkeypatch.setattr("app.routers.detection.get_classifier", lambda: FakeClassifier())
    monkeypatch.setattr("app.routers.classification.get_classifier", lambda: FakeClassifier())
    monkeypatch.setattr("app.routers.users.get_classifier", lambda: FakeClassifier())
    monkeypatch.setattr(scan_repository, "save", lambda **kwargs: {"id": "scan-1"})

    files = {"image": ("photo.jpg", _jpeg_bytes(), "image/jpeg")}
    assert admin_and_user_client.post("/api/v1/detect", files=files).status_code == 200
    assert admin_and_user_client.post("/api/v1/classify", files=files).status_code == 200
    assert admin_and_user_client.post("/api/v1/analyze", files=files).status_code == 200

    today = datetime.now(timezone.utc).date().isoformat()
    response = admin_and_user_client.get(
        "/api/v1/admin/stats/model",
        params={"from": today, "to": today, "granularity": "day"},
    )
    assert response.status_code == 200
    body = response.json()

    assert body["active_models"]["detection"]["loaded"] is True
    assert body["active_models"]["detection"]["metrics"]["inferences"] == 2.0
    assert body["active_models"]["detection"]["metrics"]["avg_latency_ms"] >= 0.0
    assert body["active_models"]["classification"]["loaded"] is True
    assert body["active_models"]["classification"]["name"] == "MobileNetV4-Conv-Medium"
    assert body["active_models"]["classification"]["metrics"]["inferences"] == 2.0
    assert body["active_models"]["classification"]["metrics"]["avg_latency_ms"] >= 0.0

    summary = body["summary"]
    assert summary["requests"] == 3
    assert summary["detection_inferences"] == 2
    assert summary["classification_inferences"] == 2
    assert summary["avg_detection_ms"] >= 0.0
    assert summary["avg_classification_ms"] >= 0.0
    assert summary["avg_total_ms"] >= 0.0
    assert summary["p95_total_ms"] >= 0.0
    assert len(body["series"]) == 1
    assert body["series"][0]["period"] == today
    assert body["series"][0]["detection_inferences"] == 2
    assert body["series"][0]["classification_inferences"] == 2


def test_admin_model_stats_validates_date_range(admin_and_user_client):
    response = admin_and_user_client.get(
        "/api/v1/admin/stats/model",
        params={"from": "2026-12-20", "to": "2026-12-10"},
    )
    assert response.status_code == 400

