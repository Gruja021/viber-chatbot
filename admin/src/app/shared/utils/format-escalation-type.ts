const ESCALATION_TYPE_LABELS: Record<string, string> = {
  ai_escalation: 'AI Escalation',
  credit_limit: 'Credit Limit',
  handover_keyword: 'Handover Keyword',
  off_hours: 'Off Hours',
};

export function formatEscalationType(type: string): string {
  return ESCALATION_TYPE_LABELS[type] || type;
}
