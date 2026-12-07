import { pool } from '../../config/database';
import { AnalyticsPeriod, AnalyticsSummary, DailyVolume, PlatformBreakdown, EscalationBreakdown } from './analytics.types';

function periodToInterval(period: AnalyticsPeriod): string {
  switch (period) {
    case '7d': return '7 days';
    case '30d': return '30 days';
    case '90d': return '90 days';
    default: return '30 days';
  }
}

export const analyticsRepository = {
  async getSummary(tenantId: string, period: AnalyticsPeriod): Promise<AnalyticsSummary> {
    const interval = periodToInterval(period);

    const [convResult, escalatedResult, avgMsgResult, creditsResult] = await Promise.all([
      pool.query<{ total: string; ai_resolved: string }>(
        `SELECT
           COUNT(*) as total,
           COUNT(*) FILTER (WHERE conversation_status = 'ai_active' OR conversation_status = 'closed') as ai_resolved
         FROM conversations
         WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval`,
        [tenantId, interval]
      ),
      pool.query<{ count: string }>(
        `SELECT COUNT(*) as count FROM escalations
         WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval`,
        [tenantId, interval]
      ),
      pool.query<{ avg_messages: string }>(
        `SELECT COALESCE(AVG(ai_message_count), 0) as avg_messages
         FROM conversations
         WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval AND ai_message_count > 0`,
        [tenantId, interval]
      ),
      pool.query<{ total_credits: string }>(
        `SELECT COALESCE(SUM(credits_charged), 0) as total_credits
         FROM ai_credit_log
         WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval`,
        [tenantId, interval]
      ),
    ]);

    const total = parseInt(convResult.rows[0].total, 10);
    const escalated = parseInt(escalatedResult.rows[0].count, 10);
    const aiResolved = Math.max(0, total - escalated);
    const rate = total > 0 ? Math.round((aiResolved / total) * 100) : 0;

    return {
      total_conversations: total,
      ai_resolved: aiResolved,
      escalated,
      ai_resolution_rate: rate,
      avg_ai_messages_per_conversation: parseFloat(parseFloat(avgMsgResult.rows[0].avg_messages).toFixed(1)),
      total_credits_used: parseInt(creditsResult.rows[0].total_credits, 10),
    };
  },

  async getDailyVolumes(tenantId: string, period: AnalyticsPeriod): Promise<DailyVolume[]> {
    const interval = periodToInterval(period);

    const { rows } = await pool.query<DailyVolume>(
      `SELECT
         d.date::text as date,
         COALESCE(c.conversations, 0)::int as conversations,
         COALESCE(m.messages, 0)::int as messages,
         COALESCE(e.escalations, 0)::int as escalations
       FROM generate_series(
         (NOW() - $2::interval)::date,
         NOW()::date,
         '1 day'::interval
       ) AS d(date)
       LEFT JOIN (
         SELECT created_at::date as day, COUNT(*) as conversations
         FROM conversations WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval
         GROUP BY day
       ) c ON c.day = d.date
       LEFT JOIN (
         SELECT m.created_at::date as day, COUNT(*) as messages
         FROM messages m
         JOIN conversations conv ON conv.id = m.conversation_id
         WHERE conv.tenant_id = $1 AND m.created_at >= NOW() - $2::interval
         GROUP BY day
       ) m ON m.day = d.date
       LEFT JOIN (
         SELECT created_at::date as day, COUNT(*) as escalations
         FROM escalations WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval
         GROUP BY day
       ) e ON e.day = d.date
       ORDER BY d.date ASC`,
      [tenantId, interval]
    );
    return rows;
  },

  async getPlatformBreakdown(tenantId: string, period: AnalyticsPeriod): Promise<PlatformBreakdown[]> {
    const interval = periodToInterval(period);

    const { rows } = await pool.query<{ platform: string; count: string }>(
      `SELECT platform, COUNT(*) as count
       FROM conversations
       WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval
       GROUP BY platform ORDER BY count DESC`,
      [tenantId, interval]
    );

    const total = rows.reduce((sum, r) => sum + parseInt(r.count, 10), 0);
    return rows.map(r => ({
      platform: r.platform,
      count: parseInt(r.count, 10),
      percentage: total > 0 ? Math.round((parseInt(r.count, 10) / total) * 100) : 0,
    }));
  },

  async getEscalationBreakdown(tenantId: string, period: AnalyticsPeriod): Promise<EscalationBreakdown[]> {
    const interval = periodToInterval(period);

    const { rows } = await pool.query<{ escalation_type: string; count: string }>(
      `SELECT escalation_type, COUNT(*) as count
       FROM escalations
       WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval
       GROUP BY escalation_type ORDER BY count DESC`,
      [tenantId, interval]
    );

    return rows.map(r => ({
      escalation_type: r.escalation_type,
      count: parseInt(r.count, 10),
    }));
  },

  async getTopEscalationReasons(tenantId: string, period: AnalyticsPeriod, limit: number = 10): Promise<{ reason: string; count: number }[]> {
    const interval = periodToInterval(period);

    const { rows } = await pool.query<{ reason: string; count: string }>(
      `SELECT reason, COUNT(*) as count
       FROM escalations
       WHERE tenant_id = $1 AND created_at >= NOW() - $2::interval
       GROUP BY reason ORDER BY count DESC LIMIT $3`,
      [tenantId, interval, limit]
    );

    return rows.map(r => ({ reason: r.reason, count: parseInt(r.count, 10) }));
  },
};
