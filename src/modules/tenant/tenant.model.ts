export type TenantStatus = 'active' | 'inactive' | 'suspended';
export type DatabaseType = 'google_sheets' | 'woocommerce' | 'postgresql' | 'mysql' | 'rest_api';
export type ChatwootSetupStatus = 'none' | 'pending' | 'completed' | 'failed';

export type DayOfWeek = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface DaySchedule {
  start: string; // "09:00"
  end: string;   // "17:00"
}

export type WorkingHours = Partial<Record<DayOfWeek, DaySchedule>>;

export interface Tenant {
  id: string;
  slug: string;
  firm_name: string;
  viber_auth_token: string | null;
  telegram_bot_token: string | null;
  whatsapp_phone_number_id: string | null;
  whatsapp_access_token: string | null;
  database_type: DatabaseType | null;
  database_credentials: Buffer | null;
  system_prompt: string;
  openai_api_key: string | null;
  openai_model: string | null;
  chatwoot_account_id: number | null;
  chatwoot_inbox_id: number | null;
  chatwoot_api_token: string | null;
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
  credits_reset_at: Date | null;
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
  created_at: Date;
  updated_at: Date;
}

export interface CreateTenantInput {
  slug: string;
  firm_name: string;
  viber_auth_token?: string;
  telegram_bot_token?: string;
  whatsapp_phone_number_id?: string;
  whatsapp_access_token?: string;
  database_type?: DatabaseType;
  database_credentials?: string; // plaintext JSON, will be encrypted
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

export interface UpdateTenantInput {
  slug?: string;
  firm_name?: string;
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
  status?: TenantStatus;
}

export interface TenantPublic {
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
  credits_reset_at: Date | null;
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
  created_at: Date;
  updated_at: Date;
}
