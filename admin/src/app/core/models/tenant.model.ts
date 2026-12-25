export type TenantStatus = 'active' | 'inactive' | 'suspended';
export type DatabaseType = 'google_sheets' | 'woocommerce' | 'postgresql' | 'mysql' | 'rest_api';
export type ChatwootSetupStatus = 'none' | 'pending' | 'completed' | 'failed';
export type DayOfWeek = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface DaySchedule {
  start: string;
  end: string;
}

export type WorkingHours = Partial<Record<DayOfWeek, DaySchedule>>;

export interface Tenant {
  id: string;
  slug: string;
  firm_name: string;
  has_viber_token: boolean;
  has_telegram_token: boolean;
  has_whatsapp_token: boolean;
  whatsapp_phone_number_id: string | null;
  database_type: DatabaseType | null;
  has_database_credentials: boolean;
  system_prompt: string;
  openai_model: string | null;
  has_openai_api_key: boolean;
  chatwoot_account_id: number | null;
  chatwoot_inbox_id: number | null;
  timezone: string;
  working_hours: WorkingHours;
  handover_keywords: string[];
  agent_timeout_seconds: number;
  session_timeout_hours: number;
  chatwoot_setup_status: ChatwootSetupStatus;
  chatwoot_setup_error: string | null;
  monthly_credit_limit: number | null;
  credits_used: number;
  bonus_credits: number;
  credits_reset_at: string | null;
  per_conversation_message_limit: number | null;
  credit_limit_message: string | null;
  auto_escalate_media: boolean;
  media_response_message: string | null;
  media_storage_quota_mb: number | null;
  widget_color: string | null;
  widget_bottom_offset: number | null;
  web_agent_timeout_seconds: number;
  web_escalation_message: string | null;
  status: TenantStatus;
  created_at: string;
  updated_at: string;
}

export interface TenantPublic {
  id: string;
  slug: string;
  firm_name: string;
  database_type: DatabaseType | null;
  has_database_credentials: boolean;
  system_prompt: string;
  openai_model: string | null;
  has_openai_api_key: boolean;
  chatwoot_account_id: number | null;
  chatwoot_inbox_id: number | null;
  timezone: string;
  working_hours: WorkingHours;
  handover_keywords: string[];
  agent_timeout_seconds: number;
  session_timeout_hours: number;
  chatwoot_setup_status: ChatwootSetupStatus;
  chatwoot_setup_error: string | null;
  status: TenantStatus;
  created_at: string;
  updated_at: string;
}

export interface ChatwootAgent {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface CreateTenantInput {
  slug: string;
  firm_name: string;
  viber_auth_token?: string;
  telegram_bot_token?: string;
  whatsapp_phone_number_id?: string;
  whatsapp_access_token?: string;
  database_type?: DatabaseType;
  database_credentials?: string;
  system_prompt?: string;
  openai_api_key?: string;
  openai_model?: string;
  chatwoot_account_id?: number;
  chatwoot_inbox_id?: number;
  chatwoot_api_token?: string;
  timezone?: string;
  working_hours?: WorkingHours;
  handover_keywords?: string[];
  agent_timeout_seconds?: number;
  session_timeout_hours?: number;
  monthly_credit_limit?: number | null;
  per_conversation_message_limit?: number | null;
  bonus_credits?: number;
  credit_limit_message?: string | null;
  auto_escalate_media?: boolean;
  media_response_message?: string | null;
  media_storage_quota_mb?: number | null;
  widget_color?: string | null;
  widget_bottom_offset?: number | null;
  web_agent_timeout_seconds?: number;
  web_escalation_message?: string | null;
  auto_setup_chatwoot?: boolean;
}

export interface UpdateTenantInput extends Partial<CreateTenantInput> {
  status?: TenantStatus;
}

export interface TenantHealthCheck {
  check: string;
  healthy: boolean;
  detail: string;
}

export interface TenantHealthResponse {
  tenant_id: string;
  checks: TenantHealthCheck[];
  allHealthy: boolean;
}

export interface SystemHealth {
  status: 'ok' | 'degraded';
  database: 'connected' | 'disconnected';
  redis: 'connected' | 'disconnected';
  timestamp: string;
}

// --- AI Credit types ---

export type CreditType = 'text_response' | 'database_search' | 'image_analysis' | 'pdf_analysis';

export interface CreditUsageSummary {
  tenant_id: string;
  monthly_credit_limit: number | null;
  credits_used: number;
  bonus_credits: number;
  credits_remaining: number | null;
  credits_reset_at: string | null;
  per_conversation_message_limit: number | null;
  breakdown: {
    credit_type: CreditType;
    total_credits: number;
    count: number;
  }[];
}

// --- Supported AI Models ---

export interface SupportedModel {
  id: string;
  multiplier: number;
  is_default: boolean;
}

export interface SupportedModelsResponse {
  models: SupportedModel[];
  default_model: string;
  unknown_model_multiplier: number;
}

// --- Multi-connector types ---

export interface TenantConnector {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  database_type: DatabaseType;
  has_credentials: boolean;
  is_active: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface CreateConnectorInput {
  name: string;
  description?: string;
  database_type: DatabaseType;
  database_credentials: string;
  is_active?: boolean;
  priority?: number;
}

export interface UpdateConnectorInput {
  name?: string;
  description?: string;
  database_type?: DatabaseType;
  database_credentials?: string;
  is_active?: boolean;
  priority?: number;
}

// --- Escalation types ---

export type EscalationType = 'ai_escalation' | 'credit_limit' | 'handover_keyword' | 'off_hours' | 'media_escalation';

export interface Escalation {
  id: string;
  tenant_id: string;
  conversation_id: string;
  escalation_type: EscalationType;
  reason: string;
  user_message: string | null;
  resolved: boolean;
  resolved_at: string | null;
  knowledge_base_entry_id: string | null;
  created_at: string;
}

export interface EscalationStats {
  total: number;
  unresolved: number;
  by_type: {
    escalation_type: EscalationType;
    count: number;
  }[];
  top_reasons: {
    reason: string;
    count: number;
    escalation_type: EscalationType;
  }[];
}

// --- Knowledge Base types ---

export interface KBEntry {
  id: string;
  tenant_id: string;
  question: string;
  answer: string;
  keywords: string[];
  is_active: boolean;
  usage_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateKBInput {
  question: string;
  answer: string;
  keywords?: string[];
  is_active?: boolean;
}

export interface UpdateKBInput {
  question?: string;
  answer?: string;
  keywords?: string[];
  is_active?: boolean;
}

// --- Analytics types ---

export type AnalyticsPeriod = '7d' | '30d' | '90d';

export interface AnalyticsSummary {
  total_conversations: number;
  ai_resolved: number;
  escalated: number;
  ai_resolution_rate: number;
  avg_ai_messages_per_conversation: number;
  total_credits_used: number;
}

export interface DailyVolume {
  date: string;
  conversations: number;
  messages: number;
  escalations: number;
}

export interface PlatformBreakdown {
  platform: string;
  count: number;
  percentage: number;
}

export interface EscalationBreakdown {
  escalation_type: string;
  count: number;
}

export interface AnalyticsDashboard {
  period: AnalyticsPeriod;
  summary: AnalyticsSummary;
  daily_volumes: DailyVolume[];
  platform_breakdown: PlatformBreakdown[];
  escalation_breakdown: EscalationBreakdown[];
  top_escalation_reasons: { reason: string; count: number }[];
}

// --- Media Storage types ---

export interface MediaStorageStats {
  global_limit_mb: number;
  total_used_mb: number;
  tenant_usage: MediaStorageTenantUsage[];
}

export interface MediaStorageTenantUsage {
  tenant_id: string;
  tenant_slug: string;
  firm_name: string;
  used_mb: number;
  quota_mb: number | null;
}

export interface MediaUsage {
  used_mb: number;
  quota_mb: number | null;
  attachment_count: number;
}
