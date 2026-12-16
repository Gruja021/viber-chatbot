export type EscalationType = 'ai_escalation' | 'credit_limit' | 'handover_keyword' | 'off_hours' | 'media_escalation';

export interface Escalation {
  id: string;
  tenant_id: string;
  conversation_id: string;
  escalation_type: EscalationType;
  reason: string;
  user_message: string | null;
  resolved: boolean;
  resolved_at: Date | null;
  knowledge_base_entry_id: string | null;
  created_at: Date;
}

export interface CreateEscalationInput {
  tenant_id: string;
  conversation_id: string;
  escalation_type: EscalationType;
  reason: string;
  user_message?: string;
}

export interface EscalationQueryOptions {
  resolved?: boolean;
  limit?: number;
  offset?: number;
  types?: EscalationType[];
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
