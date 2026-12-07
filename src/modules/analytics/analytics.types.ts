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
