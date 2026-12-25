"""Supabase-backed user profile repository."""
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings
from app.core.logger import logger


settings = get_settings()


class SupabaseUserRepository:
    """Reads and updates profiles through Supabase PostgREST using server credentials."""

    def _url(self, resource: str = "profiles") -> str:
        if not settings.SUPABASE_URL or not settings.supabase_server_key:
            logger.error("Supabase profile storage is not configured.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "error": {
                        "code": "SUPABASE_NOT_CONFIGURED",
                        "message": "Penyimpanan pengguna belum dikonfigurasi di server.",
                    }
                },
            )
        return f"{settings.SUPABASE_URL.rstrip('/')}/rest/v1/{resource}"

    def _headers(self, prefer: str = "return=representation") -> Dict[str, str]:
        server_key = settings.supabase_server_key
        return {
            "apikey": server_key,
            "Authorization": f"Bearer {server_key}",
            "Content-Type": "application/json",
            "Prefer": prefer,
        }

    def _request(
        self,
        method: str,
        *,
        resource: str = "profiles",
        params: Optional[Dict[str, str]] = None,
        payload: Optional[Dict[str, Any]] = None,
        prefer: str = "return=representation",
    ) -> httpx.Response:
        try:
            response = httpx.request(
                method,
                self._url(resource),
                headers=self._headers(prefer),
                params=params,
                json=payload,
                timeout=10.0,
            )
        except httpx.RequestError as exc:
            logger.exception("Supabase profile request failed")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "error": {
                        "code": "SUPABASE_UNAVAILABLE",
                        "message": "Layanan profil Supabase tidak dapat dihubungi.",
                    }
                },
            ) from exc

        if response.is_error:
            logger.error("Supabase profile request returned HTTP %s", response.status_code)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": {
                        "code": "SUPABASE_PROFILE_ERROR",
                        "message": "Layanan profil Supabase gagal memproses permintaan.",
                    }
                },
            )
        return response

    @staticmethod
    def _rows(response: httpx.Response) -> List[Dict[str, Any]]:
        try:
            rows = response.json()
        except ValueError as exc:
            logger.exception("Supabase returned invalid profile JSON")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": {
                        "code": "SUPABASE_PROFILE_INVALID_RESPONSE",
                        "message": "Respons profil Supabase tidak valid.",
                    }
                },
            ) from exc
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            logger.error("Supabase returned a profile response with an unexpected shape.")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": {
                        "code": "SUPABASE_PROFILE_INVALID_RESPONSE",
                        "message": "Respons profil Supabase tidak valid.",
                    }
                },
            )
        return rows

    def delete_auth_user(self, user_id: str) -> None:
        """Delete the Supabase Auth user. profiles, scans and chat rows go with it (ON DELETE CASCADE)."""
        try:
            user_id = str(uuid.UUID(str(user_id)))  # also keeps odd values out of the request path
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"error": {"code": "VALIDATION_ERROR", "message": "ID pengguna tidak valid."}},
            ) from exc
        self._url()  # raises 503 when Supabase is not configured
        url = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/admin/users/{user_id}"
        try:
            response = httpx.request("DELETE", url, headers=self._headers("return=minimal"), timeout=10.0)
        except httpx.RequestError as exc:
            logger.exception("Supabase account deletion request failed")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={"error": {"code": "SUPABASE_UNAVAILABLE", "message": "Layanan akun Supabase tidak dapat dihubungi."}},
            ) from exc
        if response.status_code == 404:
            return  # already gone: deleting twice is fine
        if response.is_error:
            logger.error("Supabase account deletion returned HTTP %s", response.status_code)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={"error": {"code": "SUPABASE_ACCOUNT_DELETE_ERROR", "message": "Akun gagal dihapus di Supabase. Periksa kunci server (secret/service role)."}},
            )

    def get_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        response = self._request(
            "GET",
            params={"id": f"eq.{user_id}", "select": "*", "limit": "1"},
            prefer="",
        )
        rows = self._rows(response)
        return rows[0] if rows else None

    def mark_seen(self, user_id: str) -> None:
        self._request(
            "PATCH",
            params={"id": f"eq.{user_id}"},
            payload={"last_seen_at": datetime.now(timezone.utc).isoformat()},
            prefer="",
        )

    def list_all(
        self,
        page: int = 1,
        page_size: int = 20,
        search: Optional[str] = None,
        status_filter: Optional[str] = None,
        role_filter: Optional[str] = None,
    ) -> Tuple[List[Dict[str, Any]], int]:
        offset = (page - 1) * page_size
        params = {
            "select": "id,email,full_name,avatar_url,role,status,created_at,last_seen_at",
            "order": "created_at.desc",
            "limit": str(page_size),
            "offset": str(offset),
        }
        if search and search.strip():
            escaped_search = (
                search.strip()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
                .replace('"', '\\"')
            )
            params["or"] = (
                f'(email.ilike."*{escaped_search}*",'
                f'full_name.ilike."*{escaped_search}*")'
            )
        if status_filter:
            params["status"] = f"eq.{status_filter}"
        if role_filter:
            params["role"] = f"eq.{role_filter}"
        response = self._request(
            "GET",
            params=params,
            prefer="count=exact",
        )
        rows = self._rows(response)
        content_range = response.headers.get("content-range", "")
        total_value = content_range.rsplit("/", 1)[-1] if "/" in content_range else ""
        if not total_value.isdigit():
            logger.error("Supabase profile list omitted its exact row count.")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": {
                        "code": "SUPABASE_COUNT_MISSING",
                        "message": "Supabase tidak mengembalikan jumlah pengguna.",
                    }
                },
            )
        return rows, int(total_value)

    def admin_update(
        self,
        *,
        admin_id: str,
        admin_email: str,
        user_id: str,
        role: Optional[str] = None,
        status_value: Optional[str] = None,
        full_name: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        response = self._request(
            "POST",
            resource="rpc/admin_update_user",
            payload={
                "p_admin_id": admin_id,
                "p_admin_email": admin_email,
                "p_user_id": user_id,
                "p_role": role,
                "p_status": status_value,
                "p_full_name": full_name,
            },
        )
        rows = self._rows(response)
        return rows[0] if rows else None

    def list_admin_audit_logs(
        self, page: int = 1, page_size: int = 20
    ) -> Tuple[List[Dict[str, Any]], int]:
        offset = (page - 1) * page_size
        response = self._request(
            "GET",
            resource="admin_audit_logs",
            params={
                "select": "id,admin_email,action,target_email,details,created_at",
                "order": "created_at.desc,id.desc",
                "limit": str(page_size),
                "offset": str(offset),
            },
            prefer="count=exact",
        )
        rows = self._rows(response)
        content_range = response.headers.get("content-range", "")
        total_value = content_range.rsplit("/", 1)[-1] if "/" in content_range else ""
        if not total_value.isdigit():
            logger.error("Supabase audit log list omitted its exact row count.")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "error": {
                        "code": "SUPABASE_COUNT_MISSING",
                        "message": "Supabase tidak mengembalikan jumlah audit log.",
                    }
                },
            )
        return rows, int(total_value)

    def update(self, user_id: str, **fields: Any) -> Optional[Dict[str, Any]]:
        allowed_fields = {"full_name", "avatar_url", "role", "status"}
        invalid_fields = set(fields) - allowed_fields
        if invalid_fields:
            raise ValueError(f"Unsupported profile fields: {', '.join(sorted(invalid_fields))}")
        if not fields:
            return self.get_by_id(user_id)

        response = self._request(
            "PATCH",
            params={"id": f"eq.{user_id}", "select": "*"},
            payload=fields,
        )
        rows = self._rows(response)
        return rows[0] if rows else None


user_repository = SupabaseUserRepository()
