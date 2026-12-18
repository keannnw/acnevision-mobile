from datetime import date
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, status, HTTPException
from app.core.dependencies import get_current_user, get_current_admin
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
    return scan_repository.admin_usage_stats(
        from_date.isoformat(), to_date.isoformat(), granularity
    )


@router.get(
    "/admin/stats/model",
    status_code=status.HTTP_200_OK,
    summary="Admin Model Performance Stats (Admin Only)"
)
async def admin_model_stats(_admin: Dict[str, Any] = Depends(get_current_admin)):
    classifier = get_classifier()
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={
            "error": {
                "code": "MODEL_TELEMETRY_UNAVAILABLE",
                "message": (
                    "Statistik performa model belum tersedia karena backend "
                    "belum menyimpan metrik inferensi."
                ),
                "details": {
                    "detection_model": inference_engine.model_name,
                    "detection_version": inference_engine.version,
                    "classification_model": classifier.name if classifier else None,
                    "classification_version": classifier.version if classifier else None,
                },
            }
        },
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

