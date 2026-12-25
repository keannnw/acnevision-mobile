from datetime import date, datetime, timedelta, timezone
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, Response, status, HTTPException
from fastapi.concurrency import run_in_threadpool
from app.core.config import get_settings
from app.core.dependencies import get_current_user, get_current_admin
from app.core.model_telemetry import model_telemetry
from app.models.scan_db import scan_repository
from app.models.supabase_users import user_repository
from app.services.auth_service import auth_service
from app.models.detection_model import inference_engine
from app.models.classification_model import get_classifier
from app.schemas.user import (
    UserResponse,
    UserUpdateRequest,
    AdminUserUpdateRequest,
    UserStatsResponse,
    PaginatedAdminUsersResponse,
    PaginatedAdminAuditLogsResponse,
    AdminModelStatsResponse,
    UserRole,
    UserStatus,
)

router = APIRouter(tags=["User Profile & Accounts"])


# --- User Profile Endpoints (Self) ---

@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Current User Profile",
    description="Returns authenticated user profile details matching frontend 'Me' interface."
)
async def get_me(current_user: Dict[str, Any] = Depends(get_current_user)) -> UserResponse:
    user_repository.mark_seen(str(current_user["id"]))
    return auth_service.to_user_response(current_user)


@router.patch(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Current User Profile",
    description="Updates user profile fields (e.g. full_name, avatar_url)."
)
@router.put(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Current User Profile (PUT)",
    description="Updates user profile fields (e.g. full_name, avatar_url)."
)
async def update_me(
    payload: UserUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
) -> UserResponse:
    update_data = {}
    if payload.full_name is not None:
        update_data["full_name"] = payload.full_name.strip()
    if payload.avatar_url is not None:
        update_data["avatar_url"] = payload.avatar_url

    updated = user_repository.update(current_user["id"], **update_data)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return auth_service.to_user_response(updated)


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete Current Account and All Its Data",
    description="Permanently deletes the Supabase Auth user; profile, scans and chat history cascade with it.",
)
async def delete_me(current_user: Dict[str, Any] = Depends(get_current_user)) -> Response:
    if current_user.get("role") == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "FORBIDDEN", "message": "Akun admin tidak dapat dihapus lewat aplikasi."}},
        )
    await run_in_threadpool(user_repository.delete_auth_user, str(current_user["id"]))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/me/stats",
    response_model=UserStatsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Current User Statistics",
    description="Returns aggregate scan totals and recent scan history."
)
async def get_me_stats(current_user: Dict[str, Any] = Depends(get_current_user)) -> UserStatsResponse:
    return await auth_service.get_user_stats(current_user)


# --- Admin Management Endpoints ---

@router.get(
    "/admin/users",
    response_model=PaginatedAdminUsersResponse,
    status_code=status.HTTP_200_OK,
    summary="List All Users (Admin Only)",
    description="Paginated list of registered users for administrator panel."
)
async def list_admin_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None, max_length=100),
    status_filter: Optional[UserStatus] = Query(None, alias="status"),
    role_filter: Optional[UserRole] = Query(None, alias="role"),
    _admin: Dict[str, Any] = Depends(get_current_admin)
) -> PaginatedAdminUsersResponse:
    users_raw, total = user_repository.list_all(
        page=page,
        page_size=page_size,
        search=search,
        status_filter=status_filter,
        role_filter=role_filter,
    )
    saved_scan_counts = scan_repository.admin_user_scan_counts(
        [str(user["id"]) for user in users_raw]
    )
    user_items = [
        {
            **auth_service.to_user_response(user).model_dump(),
            "last_seen_at": user.get("last_seen_at"),
            "saved_scans": saved_scan_counts.get(str(user["id"]), 0),
        }
        for user in users_raw
    ]
    return PaginatedAdminUsersResponse(
        items=user_items,
        page=page,
        page_size=page_size,
        total=total
    )


@router.patch(
    "/admin/users/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update User Status / Role (Admin Only)",
    description="Allows administrator to suspend/activate accounts or change user roles."
)
async def admin_update_user(
    user_id: str,
    payload: AdminUserUpdateRequest,
    admin: Dict[str, Any] = Depends(get_current_admin)
) -> UserResponse:
    if user_id == str(admin["id"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": {
                    "code": "FORBIDDEN",
                    "message": "Admin tidak dapat mengubah akunnya sendiri.",
                }
            },
        )

    updated = user_repository.admin_update(
        admin_id=str(admin["id"]),
        admin_email=admin["email"],
        user_id=user_id,
        role=payload.role,
        status_value=payload.status,
        full_name=payload.full_name,
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error": {
                    "code": "USER_NOT_FOUND",
                    "message": "Pengguna tidak ditemukan.",
                }
            },
        )
    return auth_service.to_user_response(updated)


def _validate_stats_range(from_date: date, to_date: date) -> None:
    if to_date < from_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "VALIDATION_ERROR",
                    "message": "Tanggal akhir harus sama dengan atau setelah tanggal mulai.",
                }
            },
        )
    if (to_date - from_date).days > 365:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "VALIDATION_ERROR",
                    "message": "Rentang statistik maksimal 366 hari.",
                }
            },
        )


@router.get(
    "/admin/stats/usage",
    status_code=status.HTTP_200_OK,
    summary="Admin Usage Telemetry (Admin Only)"
)
async def admin_usage_stats(
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    granularity: str = Query("day", pattern="^(day|week|month)$"),
    _admin: Dict[str, Any] = Depends(get_current_admin),
):
    _validate_stats_range(from_date, to_date)
    return scan_repository.admin_usage_stats(
        from_date.isoformat(), to_date.isoformat(), granularity
    )


@router.get(
    "/admin/stats/model",
    response_model=AdminModelStatsResponse,
    status_code=status.HTTP_200_OK,
    summary="Admin Model Performance Stats (Admin Only)"
)
async def admin_model_stats(
    from_date: Optional[date] = Query(None, alias="from"),
    to_date: Optional[date] = Query(None, alias="to"),
    granularity: str = Query("day", pattern="^(day|week|month)$"),
    _admin: Dict[str, Any] = Depends(get_current_admin),
) -> AdminModelStatsResponse:
    resolved_to = to_date or datetime.now(timezone.utc).date()
    resolved_from = from_date or (resolved_to - timedelta(days=29))
    _validate_stats_range(resolved_from, resolved_to)

    settings = get_settings()
    classifier = get_classifier()
    telemetry = model_telemetry.summarize(resolved_from, resolved_to, granularity)
    summary = telemetry["summary"]

    return AdminModelStatsResponse(
        active_models={
            "detection": {
                "name": inference_engine.model_name,
                "version": inference_engine.version,
                "loaded": inference_engine.model is not None,
                "device": inference_engine.device,
                "metrics": {
                    "inferences": float(summary["detection_inferences"]),
                    "avg_latency_ms": summary["avg_detection_ms"],
                    "p95_latency_ms": summary["p95_detection_ms"],
                },
            },
            "classification": {
                "name": classifier.name if classifier else settings.CLASSIFICATION_MODEL_KEY,
                "version": classifier.version if classifier else settings.CLASSIFICATION_VERSION,
                "loaded": classifier is not None,
                "device": str(classifier.device) if classifier else "cpu",
                "metrics": {
                    "inferences": float(summary["classification_inferences"]),
                    "avg_latency_ms": summary["avg_classification_ms"],
                    "p95_latency_ms": summary["p95_classification_ms"],
                },
            },
        },
        summary=summary,
        severity_distribution=telemetry["severity_distribution"],
        series=telemetry["series"],
    )


@router.get(
    "/admin/audit-logs",
    status_code=status.HTTP_200_OK,
    summary="Admin Audit Logs (Admin Only)"
)
async def admin_audit_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _admin: Dict[str, Any] = Depends(get_current_admin)
):
    items, total = user_repository.list_admin_audit_logs(page, page_size)
    return PaginatedAdminAuditLogsResponse(
        items=items, page=page, page_size=page_size, total=total
    )

