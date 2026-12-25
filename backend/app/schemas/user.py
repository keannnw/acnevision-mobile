from typing import Optional, List, Literal, Dict, Any
from pydantic import BaseModel, EmailStr, Field


UserRole = Literal["user", "admin"]
UserStatus = Literal["active", "suspended"]


class UserRegisterRequest(BaseModel):
    email: EmailStr = Field(..., example="user@example.com")
    password: str = Field(..., min_length=6, example="password123")
    full_name: str = Field(..., min_length=2, example="Ahmad Pratama")


class UserLoginRequest(BaseModel):
    email: str = Field(..., example="user@example.com")
    password: str = Field(..., example="your-password")


class UserResponse(BaseModel):
    """Corresponds exactly to frontend 'Me' interface."""
    id: str = Field(..., example="e68d9c2a-a678-4a56-badc-205042ab27f0")
    email: str = Field(..., example="user@example.com")
    full_name: Optional[str] = Field(None, example="AcneVision User")
    avatar_url: Optional[str] = Field(None)
    role: UserRole = Field(default="user", example="user")
    status: UserStatus = Field(default="active", example="active")
    created_at: str = Field(..., example="2026-10-01T08:00:00Z")


class TokenResponse(BaseModel):
    access_token: Optional[str] = Field(None, example="eyJhbGciOi...")
    token_type: str = Field(default="bearer", example="bearer")
    user: UserResponse
    requires_email_confirmation: bool = False


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=1, example="Nama Baru")
    avatar_url: Optional[str] = Field(None)


class AdminUserUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    role: Optional[UserRole] = None
    status: Optional[UserStatus] = None


class UserStatsTotals(BaseModel):
    analyses: int = Field(default=0, example=12)
    total_lesions: int = Field(default=0, example=48)
    latest_severity: Optional[str] = Field(default="moderate", example="moderate")


class UserStatsRecentItem(BaseModel):
    scan_id: str = Field(..., example="scan-001")
    created_at: str = Field(..., example="2026-11-09T08:00:00Z")
    thumbnail_url: Optional[str] = Field(None)
    total_lesions: int = Field(..., example=5)
    severity: Optional[str] = Field(default="mild", example="mild")


class UserStatsResponse(BaseModel):
    totals: UserStatsTotals
    recent: List[UserStatsRecentItem] = Field(default_factory=list)


class PaginatedUsersResponse(BaseModel):
    items: List[UserResponse]
    page: int
    page_size: int
    total: int


class AdminUserResponse(UserResponse):
    last_seen_at: Optional[str] = None
    saved_scans: int = 0


class PaginatedAdminUsersResponse(BaseModel):
    items: List[AdminUserResponse]
    page: int
    page_size: int
    total: int


class AdminAuditLogResponse(BaseModel):
    id: int
    admin_email: str
    action: str
    target_email: Optional[str] = None
    details: Dict[str, Any]
    created_at: str


class PaginatedAdminAuditLogsResponse(BaseModel):
    items: List[AdminAuditLogResponse]
    page: int
    page_size: int
    total: int


class ActiveModelStatsEntry(BaseModel):
    name: str
    version: str
    loaded: bool
    device: str
    metrics: Dict[str, float] = Field(default_factory=dict)


class ActiveModelsSummary(BaseModel):
    detection: ActiveModelStatsEntry
    classification: ActiveModelStatsEntry


class ModelStatsSummary(BaseModel):
    requests: int
    detection_inferences: int
    classification_inferences: int
    avg_detection_ms: float
    p95_detection_ms: float
    avg_classification_ms: float
    p95_classification_ms: float
    avg_total_ms: float
    p95_total_ms: float
    error_rate: float
    no_lesion_rate: float
    low_confidence_rate: float


class ModelSeverityDistributionItem(BaseModel):
    severity: str
    scan_count: int
    avg_confidence: float
    low_conf_rate: float


class ModelStatsSeriesItem(BaseModel):
    period: str
    avg_detection_ms: float
    avg_classification_ms: float
    avg_total_ms: float
    detection_inferences: int
    classification_inferences: int
    error_rate: float
    low_confidence_rate: float
    avg_confidence: float


class AdminModelStatsResponse(BaseModel):
    active_models: ActiveModelsSummary
    summary: ModelStatsSummary
    severity_distribution: List[ModelSeverityDistributionItem]
    series: List[ModelStatsSeriesItem]


