import math
import threading
from collections import deque
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional


SEVERITY_LEVELS = ("mild", "moderate", "severe", "very_severe")


@dataclass(frozen=True)
class InferenceTelemetryRecord:
    timestamp: datetime
    endpoint: str
    detection_ms: Optional[float]
    classification_ms: Optional[float]
    total_ms: float
    lesion_count: Optional[int] = None
    severity: Optional[str] = None
    confidence: Optional[float] = None
    is_low_confidence: Optional[bool] = None
    is_error: bool = False


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    if len(ordered) == 1:
        return round(ordered[0], 2)
    rank = (len(ordered) - 1) * pct
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return round(ordered[low], 2)
    interpolated = ordered[low] + (ordered[high] - ordered[low]) * (rank - low)
    return round(interpolated, 2)


def _mean(values: List[float]) -> float:
    if not values:
        return 0.0
    return round(sum(values) / len(values), 2)


def _period_key(day: date, granularity: str) -> str:
    if granularity == "week":
        iso = day.isocalendar()
        return f"{iso.year}-W{iso.week:02d}"
    if granularity == "month":
        return f"{day.year:04d}-{day.month:02d}"
    return day.isoformat()


def _iter_periods(from_date: date, to_date: date, granularity: str) -> List[str]:
    periods: List[str] = []
    seen: set[str] = set()
    cursor = from_date
    while cursor <= to_date:
        key = _period_key(cursor, granularity)
        if key not in seen:
            seen.add(key)
            periods.append(key)
        cursor += timedelta(days=1)
    return periods


class ModelTelemetry:
    """In-memory, thread-safe collector for detection & classification inference metrics."""

    def __init__(
        self,
        max_records: int = 10_000,
        now_fn: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        self._records: deque[InferenceTelemetryRecord] = deque(maxlen=max_records)
        self._lock = threading.Lock()
        self._now_fn = now_fn

    def record(
        self,
        *,
        endpoint: str,
        detection_ms: Optional[float] = None,
        classification_ms: Optional[float] = None,
        total_ms: Optional[float] = None,
        lesion_count: Optional[int] = None,
        severity: Optional[str] = None,
        confidence: Optional[float] = None,
        is_low_confidence: Optional[bool] = None,
        is_error: bool = False,
        timestamp: Optional[datetime] = None,
    ) -> None:
        if total_ms is None:
            total_ms = (detection_ms or 0.0) + (classification_ms or 0.0)
        ts = timestamp or self._now_fn()
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        else:
            ts = ts.astimezone(timezone.utc)

        entry = InferenceTelemetryRecord(
            timestamp=ts,
            endpoint=endpoint,
            detection_ms=round(float(detection_ms), 2) if detection_ms is not None else None,
            classification_ms=(
                round(float(classification_ms), 2) if classification_ms is not None else None
            ),
            total_ms=round(float(total_ms), 2),
            lesion_count=lesion_count,
            severity=severity,
            confidence=float(confidence) if confidence is not None else None,
            is_low_confidence=is_low_confidence,
            is_error=is_error,
        )
        with self._lock:
            self._records.append(entry)

    def clear(self) -> None:
        with self._lock:
            self._records.clear()

    def summarize(
        self,
        from_date: date,
        to_date: date,
        granularity: str = "day",
    ) -> Dict[str, Any]:
        with self._lock:
            in_range = [
                r
                for r in self._records
                if from_date <= r.timestamp.date() <= to_date
            ]

        det_latencies = [r.detection_ms for r in in_range if r.detection_ms is not None]
        cls_latencies = [r.classification_ms for r in in_range if r.classification_ms is not None]
        total_latencies = [r.total_ms for r in in_range]

        requests = len(in_range)
        error_count = sum(1 for r in in_range if r.is_error)
        det_with_counts = [r for r in in_range if r.lesion_count is not None and not r.is_error]
        no_lesion_count = sum(1 for r in det_with_counts if r.lesion_count == 0)
        cls_records = [r for r in in_range if r.is_low_confidence is not None and not r.is_error]
        low_conf_count = sum(1 for r in cls_records if r.is_low_confidence)

        summary = {
            "requests": requests,
            "detection_inferences": len(det_latencies),
            "classification_inferences": len(cls_latencies),
            "avg_detection_ms": _mean(det_latencies),
            "p95_detection_ms": _percentile(det_latencies, 0.95),
            "avg_classification_ms": _mean(cls_latencies),
            "p95_classification_ms": _percentile(cls_latencies, 0.95),
            "avg_total_ms": _mean(total_latencies),
            "p95_total_ms": _percentile(total_latencies, 0.95),
            "error_rate": round(error_count / requests, 4) if requests else 0.0,
            "no_lesion_rate": (
                round(no_lesion_count / len(det_with_counts), 4) if det_with_counts else 0.0
            ),
            "low_confidence_rate": (
                round(low_conf_count / len(cls_records), 4) if cls_records else 0.0
            ),
        }

        severity_distribution = []
        for level in SEVERITY_LEVELS:
            level_rows = [
                r for r in cls_records if r.severity == level and r.confidence is not None
            ]
            count = len(level_rows)
            avg_conf = (
                round(sum(r.confidence for r in level_rows if r.confidence is not None) / count, 4)
                if count
                else 0.0
            )
            low_rate = (
                round(sum(1 for r in level_rows if r.is_low_confidence) / count, 4)
                if count
                else 0.0
            )
            severity_distribution.append(
                {
                    "severity": level,
                    "scan_count": count,
                    "avg_confidence": avg_conf,
                    "low_conf_rate": low_rate,
                }
            )

        buckets: Dict[str, List[InferenceTelemetryRecord]] = {
            period: [] for period in _iter_periods(from_date, to_date, granularity)
        }
        for r in in_range:
            key = _period_key(r.timestamp.date(), granularity)
            buckets.setdefault(key, []).append(r)

        series = []
        for period, rows in buckets.items():
            p_det = [r.detection_ms for r in rows if r.detection_ms is not None]
            p_cls = [r.classification_ms for r in rows if r.classification_ms is not None]
            p_tot = [r.total_ms for r in rows]
            p_cls_rows = [r for r in rows if r.is_low_confidence is not None and not r.is_error]
            p_confs = [r.confidence for r in p_cls_rows if r.confidence is not None]
            p_err = sum(1 for r in rows if r.is_error)
            p_low = sum(1 for r in p_cls_rows if r.is_low_confidence)
            series.append(
                {
                    "period": period,
                    "avg_detection_ms": _mean(p_det),
                    "avg_classification_ms": _mean(p_cls),
                    "avg_total_ms": _mean(p_tot),
                    "detection_inferences": len(p_det),
                    "classification_inferences": len(p_cls),
                    "error_rate": round(p_err / len(rows), 4) if rows else 0.0,
                    "low_confidence_rate": (
                        round(p_low / len(p_cls_rows), 4) if p_cls_rows else 0.0
                    ),
                    "avg_confidence": round(sum(p_confs) / len(p_confs), 4) if p_confs else 0.0,
                }
            )

        return {
            "summary": summary,
            "severity_distribution": severity_distribution,
            "series": series,
        }


model_telemetry = ModelTelemetry()

