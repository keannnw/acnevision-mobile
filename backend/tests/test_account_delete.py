from unittest.mock import patch

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.dependencies import get_current_user
from app.main import app
from app.models.supabase_users import SupabaseUserRepository, settings

USER_ID = "5f1c1f0e-8f0a-4c43-9c35-3f4f2f6c2a11"


@pytest.fixture
def configured_supabase(monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://project.example")
    monkeypatch.setattr(settings, "SUPABASE_SECRET_KEY", "server-test-key")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "")


@pytest.fixture
def client():
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_delete_auth_user_calls_supabase_admin_api(configured_supabase):
    with patch("app.models.supabase_users.httpx.request", return_value=httpx.Response(200, json={})) as request:
        SupabaseUserRepository().delete_auth_user(USER_ID)
    assert request.call_args.args[0] == "DELETE"
    assert request.call_args.args[1] == f"https://project.example/auth/v1/admin/users/{USER_ID}"
    assert request.call_args.kwargs["headers"]["apikey"] == "server-test-key"


def test_delete_auth_user_treats_missing_user_as_deleted(configured_supabase):
    with patch("app.models.supabase_users.httpx.request", return_value=httpx.Response(404, json={})):
        SupabaseUserRepository().delete_auth_user(USER_ID)


def test_delete_auth_user_reports_supabase_failure(configured_supabase):
    with patch("app.models.supabase_users.httpx.request", return_value=httpx.Response(403, json={})):
        with pytest.raises(HTTPException) as exc:
            SupabaseUserRepository().delete_auth_user(USER_ID)
    assert exc.value.status_code == 502
    assert exc.value.detail["error"]["code"] == "SUPABASE_ACCOUNT_DELETE_ERROR"


def test_delete_auth_user_rejects_non_uuid_ids(configured_supabase):
    with patch("app.models.supabase_users.httpx.request") as request:
        with pytest.raises(HTTPException) as exc:
            SupabaseUserRepository().delete_auth_user("../admin")
    assert exc.value.status_code == 400
    request.assert_not_called()


def test_delete_me_removes_the_signed_in_user(client):
    app.dependency_overrides[get_current_user] = lambda: {"id": USER_ID, "sub": USER_ID, "role": "user"}
    with patch("app.routers.users.user_repository.delete_auth_user") as delete:
        response = client.delete("/api/v1/me")
    assert response.status_code == 204
    delete.assert_called_once_with(USER_ID)


def test_delete_me_refuses_admin_accounts(client):
    app.dependency_overrides[get_current_user] = lambda: {"id": USER_ID, "sub": USER_ID, "role": "admin"}
    with patch("app.routers.users.user_repository.delete_auth_user") as delete:
        response = client.delete("/api/v1/me")
    assert response.status_code == 403
    delete.assert_not_called()
