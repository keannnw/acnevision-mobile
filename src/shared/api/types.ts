import type {
  AdminUser, AnalyzeOptions, AnalyzeResponse, AuditLogItem, ConversationItem, ConversationMessages,
  DetectOptions, DetectResponse, Granularity, Me, ModelServerStats, ModelStats, ModelUrlInfo, Paginated, RecommendationResponse, ScanDetail, ScanListItem, ScanTotals,
  SendMessageResponse, TrendPoint, UsageStats, UserRole, UserStats, UserStatus,
} from '../types/api';

export interface DateRange { from: string; to: string; granularity: Granularity }

/** Contract implemented by both the HTTP client and the offline mock (docs/05_API_SPEC.md). */
export interface AcneApi {
  /** Guest-safe detection: boxes, counts, and a severity estimate from the count. No classification. */
  detect(image: File, opts?: DetectOptions): Promise<DetectResponse>;
  analyze(image: File, opts?: AnalyzeOptions): Promise<AnalyzeResponse>;
  /** One heatmap (base64 PNG) for the whole photo. */
  getGradcam(analysisId: string): Promise<string>;

  saveScan(analysisId: string): Promise<{ scan_id: string; saved_at: string }>;
  listScans(page?: number, pageSize?: number): Promise<Paginated<ScanListItem>>;
  getScan(scanId: string): Promise<ScanDetail>;
  deleteScan(scanId: string): Promise<void>;
  /** Removes every saved scan of the signed-in user (DELETE /scans). */
  deleteAllScans(): Promise<void>;
  scanTrend(limit?: number): Promise<{ points: TrendPoint[] }>;

  recommend(analysisId: string): Promise<RecommendationResponse>;
  listConversations(page?: number): Promise<Paginated<ConversationItem>>;
  createConversation(scanId: string | null, title?: string): Promise<{ conversation_id: string }>;
  getMessages(conversationId: string): Promise<ConversationMessages>;
  sendMessage(conversationId: string, content: string): Promise<SendMessageResponse>;
  deleteConversation(conversationId: string): Promise<void>;

  getMe(): Promise<Me>;
  updateMe(patch: { full_name: string }): Promise<Me>;
  deleteAccount(): Promise<void>;
  getMyStats(): Promise<UserStats>;

  adminUsage(range: DateRange): Promise<UsageStats>;
  adminModel(range: DateRange): Promise<ModelStats>;
  adminUsers(params: { search?: string; status?: UserStatus | ''; role?: UserRole | ''; page?: number }): Promise<Paginated<AdminUser>>;
  adminUpdateUser(userId: string, patch: { status?: UserStatus; role?: UserRole }): Promise<AdminUser>;
  adminAudit(page?: number): Promise<Paginated<AuditLogItem>>;
  adminModelServer(): Promise<ModelServerStats>;
  adminScanTotals(): Promise<ScanTotals>;
  adminGetModelUrl(): Promise<ModelUrlInfo>;
  adminSetModelUrl(modelUrl: string): Promise<ModelUrlInfo>;
}

export class ApiRequestError extends Error {
  constructor(public code: string, message: string, public status = 0, public details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiRequestError';
  }
}
