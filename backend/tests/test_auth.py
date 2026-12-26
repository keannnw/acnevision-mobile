from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from cryptography.hazmat.primitives.asymmetric import ec
import jwt
import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.models.scan_db import scan_repository
from app.models.supabase_users import user_repository


client = TestClient(app)
TEST_USER_ID = "f19a10d8-6247-42c6-a329-abc123def456"
TEST_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())


def profile(user_id=TEST_USER_ID, role="user", status="active", full_name="Test User"):
    return {
        "id": user_id,
        "email": "test@example.com",
        "full_name": full_name,
        "avatar_url": None,
        "role": role,
        "status": status,
        "created_at": "2026-01-01T00:00:00+00:00",
    }


def token(user_id=TEST_USER_ID, app_metadata=None):
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": user_id,
            "aud": "authenticated",
            "iss": "https://project.example/auth/v1",
            "exp": int((now + timedelta(minutes=30)).timestamp()),
            "iat": int(now.timestamp()),
            "app_metadata": app_metadata or {},
        },
        TEST_PRIVATE_KEY,
        algorithm="ES256",
        headers={"kid": "supabase-test-key"},
    )


@pytest.fixture
def supabase_settings(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://project.example")
    monkeypatch.setattr(settings, "SUPABASE_JWKS_URL", "")
    monkeypatch.setattr(settings, "SUPABASE_JWT_ISSUER", "")
    monkeypatch.setattr(settings, "SUPABASE_JWT_AUDIENCE", "authenticated")
    monkeypatch.setattr(settings, "SUPABASE_SECRET_KEY", "test-secret-key")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    monkeypatch.setattr(
        "app.core.supabase_jwt.jwt.PyJWKClient",
        lambda url, timeout: SimpleNamespace(
            get_signing_key_from_jwt=lambda jwt_token: SimpleNamespace(
                key=TEST_PRIVATE_KEY.public_key()
            )
        ),
    )
    from app.core.supabase_jwt import _jwks_client

    _jwks_client.cache_clear()
    return settings


def test_login_is_performed_by_supabase_client():
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "test@example.com", "password": "correct-password"},
    )
    assert response.status_code == 404


def test_registration_is_performed_by_supabase_client():
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "test@example.com",
            "password": "correct-password",
            "full_name": "Test User",
        },
    )

    assert response.status_code == 404


def test_logout_is_performed_by_supabase_client():
    response = client.post("/api/v1/auth/logout")
    assert response.status_code == 404


def test_hs256_access_token_is_rejected(monkeypatch, supabase_settings):
    now = datetime.now(timezone.utc)
    hs256_token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://project.example/auth/v1",
            "exp": int((now + timedelta(minutes=30)).timestamp()),
            "iat": int(now.timestamp()),
        },
        "legacy-test-signing-secret",
        algorithm="HS256",
    )

    response = client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {hs256_token}"},
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "TOKEN_INVALID"


def test_me_and_profile_updates_use_supabase_profile(monkeypatch, supabase_settings):
    current = profile()
    monkeypatch.setattr(user_repository, "get_by_id", lambda user_id: current)
    monkeypatch.setattr(user_repository, "mark_seen", lambda user_id: None)

    def update(user_id, **fields):
        return {**current, **fields}

    monkeypatch.setattr(user_repository, "update", update)
    headers = {"Authorization": f"Bearer {token()}"}

    response = client.get("/api/v1/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["email"] == "test@example.com"

    response = client.patch(
        "/api/v1/me",
        headers=headers,
        json={"full_name": "Updated Name"},
    )
    assert response.status_code == 200
    assert response.json()["full_name"] == "Updated Name"


def test_me_accepts_es256_token_from_supabase_jwks(monkeypatch, supabase_settings):
    private_key = ec.generate_private_key(ec.SECP256R1())
    now = datetime.now(timezone.utc)
    es256_token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://project.example/auth/v1",
            "exp": int((now + timedelta(minutes=30)).timestamp()),
            "iat": int(now.timestamp()),
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "supabase-test-key"},
    )
    jwks_urls = []
    jwks_client = SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=private_key.public_key())
    )
    monkeypatch.setattr(
        "app.core.supabase_jwt.jwt.PyJWKClient",
        lambda url, timeout: jwks_urls.append(url) or jwks_client,
    )
    monkeypatch.setattr(user_repository, "get_by_id", lambda user_id: profile(user_id))
    monkeypatch.setattr(user_repository, "mark_seen", lambda user_id: None)

    response = client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {es256_token}"},
    )

    assert response.status_code == 200
    assert response.json()["id"] == TEST_USER_ID
    assert jwks_urls == [
        "https://project.example/auth/v1/.well-known/jwks.json"
    ]


def test_protected_openapi_routes_declare_bearer_auth():
    operation = app.openapi()["paths"]["/api/v1/detect"]["post"]

    assert operation["security"] == [{"HTTPBearer": []}]


def test_es256_token_with_invalid_signature_is_rejected(monkeypatch, supabase_settings):
    signing_key = ec.generate_private_key(ec.SECP256R1())
    other_key = ec.generate_private_key(ec.SECP256R1())
    now = datetime.now(timezone.utc)
    es256_token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://project.example/auth/v1",
            "exp": int((now + timedelta(minutes=30)).timestamp()),
            "iat": int(now.timestamp()),
        },
        signing_key,
        algorithm="ES256",
        headers={"kid": "supabase-test-key"},
    )
    jwks_client = SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=other_key.public_key())
    )
    monkeypatch.setattr("app.core.supabase_jwt._jwks_client", lambda url: jwks_client)

    response = client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {es256_token}"},
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "TOKEN_INVALID"


def test_es256_jwks_connection_failure_returns_service_unavailable(
    monkeypatch, supabase_settings
):
    signing_key = ec.generate_private_key(ec.SECP256R1())
    now = datetime.now(timezone.utc)
    es256_token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://project.example/auth/v1",
            "exp": int((now + timedelta(minutes=30)).timestamp()),
            "iat": int(now.timestamp()),
        },
        signing_key,
        algorithm="ES256",
        headers={"kid": "supabase-test-key"},
    )

    def fail_to_fetch(token):
        raise jwt.PyJWKClientConnectionError("JWKS unavailable")

    monkeypatch.setattr(
        "app.core.supabase_jwt._jwks_client",
        lambda url: SimpleNamespace(get_signing_key_from_jwt=fail_to_fetch),
    )

    response = client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {es256_token}"},
    )

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AUTH_VERIFICATION_UNAVAILABLE"


def test_admin_user_listing_uses_profile_role_and_blocks_regular_users(
    monkeypatch, supabase_settings
):
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, role="admin" if user_id == "admin-id" else "user"),
    )
    monkeypatch.setattr(
        user_repository,
        "list_all",
        lambda **kwargs: ([profile(role="user")], 1),
    )
    monkeypatch.setattr(scan_repository, "admin_user_scan_counts", lambda user_ids: {})

    denied = client.get(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {token('regular-id')}"},
    )
    assert denied.status_code == 403

    allowed = client.get(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {token('admin-id')}"},
    )
    assert allowed.status_code == 200
    assert allowed.json()["total"] == 1


def test_admin_user_filters_and_scan_counts_are_returned(monkeypatch, supabase_settings):
    admin_id = "admin-id"
    target_id = "user-id"
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, role="admin" if user_id == admin_id else "user"),
    )
    calls = {}

    def list_all(**kwargs):
        calls.update(kwargs)
        return ([profile(target_id)], 1)

    monkeypatch.setattr(user_repository, "list_all", list_all)
    monkeypatch.setattr(
        scan_repository,
        "admin_user_scan_counts",
        lambda user_ids: {target_id: 3},
    )
    response = client.get(
        "/api/v1/admin/users",
        params={"search": "test@example.com", "status": "active", "role": "user"},
        headers={"Authorization": f"Bearer {token(admin_id)}"},
    )

    assert response.status_code == 200
    assert calls["search"] == "test@example.com"
    assert calls["status_filter"] == "active"
    assert calls["role_filter"] == "user"
    assert response.json()["items"][0]["saved_scans"] == 3
    assert response.json()["items"][0]["last_seen_at"] is None


def test_admin_update_is_atomic_audited_and_cannot_change_self(monkeypatch, supabase_settings):
    admin_id = "admin-id"
    target_id = "user-id"
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, role="admin" if user_id == admin_id else "user"),
    )
    calls = []

    def admin_update(**kwargs):
        calls.append(kwargs)
        return profile(target_id, role=kwargs["role"], status=kwargs["status_value"])

    monkeypatch.setattr(user_repository, "admin_update", admin_update)
    headers = {"Authorization": f"Bearer {token(admin_id)}"}
    response = client.patch(
        f"/api/v1/admin/users/{target_id}",
        headers=headers,
        json={"role": "admin", "status": "suspended"},
    )

    assert response.status_code == 200
    assert calls[0]["admin_id"] == admin_id
    assert calls[0]["role"] == "admin"
    assert calls[0]["status_value"] == "suspended"

    response = client.patch(
        f"/api/v1/admin/users/{admin_id}",
        headers=headers,
        json={"status": "suspended"},
    )
    assert response.status_code == 403
    assert len(calls) == 1


def test_admin_audit_endpoint_returns_persisted_contract(monkeypatch, supabase_settings):
    admin_id = "admin-id"
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, role="admin"),
    )
    monkeypatch.setattr(
        user_repository,
        "list_admin_audit_logs",
        lambda page, page_size: (
            [{
                "id": 8,
                "admin_email": "admin@example.com",
                "action": "user.suspend",
                "target_email": "user@example.com",
                "details": {"from": "active", "to": "suspended"},
                "created_at": "2026-12-18T10:00:00+00:00",
            }],
            1,
        ),
    )

    response = client.get(
        "/api/v1/admin/audit-logs",
        headers={"Authorization": f"Bearer {token(admin_id)}"},
    )

    assert response.status_code == 200
    assert response.json()["items"][0]["action"] == "user.suspend"
    assert response.json()["items"][0]["target_email"] == "user@example.com"
    assert response.json()["total"] == 1


def test_admin_user_repository_builds_filtered_postgrest_query(monkeypatch):
    captured = {}
    response = httpx.Response(
        200,
        json=[],
        headers={"content-range": "0-0/0"},
    )

    def request(method, **kwargs):
        captured.update(kwargs)
        return response

    monkeypatch.setattr(user_repository, "_request", request)
    users, total = user_repository.list_all(
        page=2,
        page_size=20,
        search='alice_%@"',
        status_filter="active",
        role_filter="user",
    )

    assert users == []
    assert total == 0
    assert captured["params"]["offset"] == "20"
    assert captured["params"]["status"] == "eq.active"
    assert captured["params"]["role"] == "eq.user"
    assert captured["params"]["or"] == r'(email.ilike."*alice\_\%@\"*",full_name.ilike."*alice\_\%@\"*")'


def test_admin_user_repository_uses_atomic_audit_rpc(monkeypatch):
    captured = {}
    response = httpx.Response(200, json=[])

    def request(method, **kwargs):
        captured.update(kwargs)
        return response

    monkeypatch.setattr(user_repository, "_request", request)
    result = user_repository.admin_update(
        admin_id="admin-id",
        admin_email="admin@example.com",
        user_id="target-id",
        role="admin",
        status_value="suspended",
    )

    assert result is None
    assert captured["resource"] == "rpc/admin_update_user"
    assert captured["payload"]["p_admin_email"] == "admin@example.com"
    assert captured["payload"]["p_role"] == "admin"
    assert captured["payload"]["p_status"] == "suspended"


def test_admin_usage_stats_passes_date_range_and_rejects_reversed_dates(
    monkeypatch, supabase_settings
):
    admin_id = "admin-id"
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, role="admin"),
    )
    calls = []

    def usage_stats(from_date, to_date, granularity):
        calls.append((from_date, to_date, granularity))
        return {"totals": {}, "series": []}

    monkeypatch.setattr(scan_repository, "admin_usage_stats", usage_stats)
    headers = {"Authorization": f"Bearer {token(admin_id)}"}
    response = client.get(
        "/api/v1/admin/stats/usage",
        params={"from": "2026-12-01", "to": "2026-12-18", "granularity": "week"},
        headers=headers,
    )

    assert response.status_code == 200
    assert calls == [("2026-12-01", "2026-12-18", "week")]

    response = client.get(
        "/api/v1/admin/stats/usage",
        params={"from": "2026-12-18", "to": "2026-12-01"},
        headers=headers,
    )
    assert response.status_code == 400


def test_model_admin_stats_returns_telemetry_payload(monkeypatch, supabase_settings):
    admin_id = "admin-id"
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, role="admin"),
    )
    monkeypatch.setattr("app.routers.users.get_classifier", lambda: None)

    response = client.get(
        "/api/v1/admin/stats/model",
        headers={"Authorization": f"Bearer {token(admin_id)}"},
    )

    assert response.status_code == 200
    body = response.json()
    assert "detection" in body["active_models"]
    assert "classification" in body["active_models"]
    assert "avg_detection_ms" in body["summary"]
    assert "avg_classification_ms" in body["summary"]
    assert "detection_inferences" in body["summary"]
    assert "classification_inferences" in body["summary"]
    assert len(body["severity_distribution"]) == 4
    assert len(body["series"]) == 30


def test_suspended_profile_cannot_use_protected_routes(monkeypatch, supabase_settings):
    monkeypatch.setattr(
        user_repository,
        "get_by_id",
        lambda user_id: profile(user_id, status="suspended"),
    )
    response = client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {token()}"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ACCOUNT_SUSPENDED"


def test_login_endpoint_is_not_exposed_by_backend():
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "test@example.com", "password": "wrong-password"},
    )
    assert response.status_code == 404


def _es256_token_issued_at(private_key, issued_at):
    return jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://project.example/auth/v1",
            "exp": int((issued_at + timedelta(minutes=30)).timestamp()),
            "iat": int(issued_at.timestamp()),
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "supabase-test-key"},
    )


def _use_jwks_key(monkeypatch, private_key):
    jwks_client = SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=private_key.public_key())
    )
    monkeypatch.setattr("app.core.supabase_jwt.jwt.PyJWKClient", lambda url, timeout: jwks_client)
    monkeypatch.setattr(user_repository, "get_by_id", lambda user_id: profile(user_id))
    monkeypatch.setattr(user_repository, "mark_seen", lambda user_id: None)


def test_token_issued_a_few_seconds_ahead_of_server_clock_is_accepted(monkeypatch, supabase_settings):
    """Supabase stamps iat with its own clock; a laptop clock ~2s behind must not 401 a brand-new login."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    _use_jwks_key(monkeypatch, private_key)
    token_from_the_future = _es256_token_issued_at(private_key, datetime.now(timezone.utc) + timedelta(seconds=5))

    response = client.get("/api/v1/me", headers={"Authorization": f"Bearer {token_from_the_future}"})

    assert response.status_code == 200


def test_token_issued_far_in_the_future_is_still_rejected(monkeypatch, supabase_settings):
    private_key = ec.generate_private_key(ec.SECP256R1())
    _use_jwks_key(monkeypatch, private_key)
    bogus = _es256_token_issued_at(private_key, datetime.now(timezone.utc) + timedelta(hours=1))

    response = client.get("/api/v1/me", headers={"Authorization": f"Bearer {bogus}"})

    assert response.status_code == 401
