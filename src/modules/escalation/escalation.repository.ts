import { pool } from '../../config/database';
import { Escalation, CreateEscalationInput, EscalationStats, EscalationType, EscalationQueryOptions } from './escalation.types';

export const escalationRepository = {
  async create(input: CreateEscalationInput): Promise<Escalation> {
    const { rows } = await pool.query<Escalation>(
      `INSERT INTO escalations (tenant_id, conversation_id, escalation_type, reason, user_message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.tenant_id, input.conversation_id, input.escalation_type, input.reason, input.user_message || null]
    );
    return rows[0];
  },

  async findByTenantId(
    tenantId: string,
    options: EscalationQueryOptions = {}
  ): Promise<Escalation[]> {
    const conditions = ['tenant_id = $1'];
    const values: unknown[] = [tenantId];
    let idx = 2;

    if (options.resolved !== undefined) {
      conditions.push(`resolved = $${idx++}`);
      values.push(options.resolved);
    }

    if (options.types && options.types.length > 0) {
      conditions.push(`escalation_type = ANY($${idx++})`);
      values.push(options.types);
    }

    const limit = options.limit || 50;
    const offset = options.offset || 0;

    const { rows } = await pool.query<Escalation>(
      `SELECT * FROM escalations WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC LIMIT $${idx++} OFFSET $${idx}`,
      [...values, limit, offset]
    );
    return rows;
  },

  async findById(id: string): Promise<Escalation | null> {
    const { rows } = await pool.query<Escalation>(
      'SELECT * FROM escalations WHERE id = $1',
      [id]
    );
    return rows[0] || null;
  },

  async markResolved(id: string, knowledgeBaseEntryId?: string): Promise<Escalation | null> {
    const { rows } = await pool.query<Escalation>(
      `UPDATE escalations SET resolved = true, resolved_at = NOW(), knowledge_base_entry_id = COALESCE($2, knowledge_base_entry_id)
       WHERE id = $1 RETURNING *`,
      [id, knowledgeBaseEntryId || null]
    );
    return rows[0] || null;
  },

  async deleteById(id: string): Promise<boolean> {
    const { rowCount } = await pool.query(
      'DELETE FROM escalations WHERE id = $1',
      [id]
    );
    return (rowCount ?? 0) > 0;
  },

  async deleteResolved(tenantId: string): Promise<number> {
    const { rowCount } = await pool.query(
      'DELETE FROM escalations WHERE tenant_id = $1 AND resolved = true',
      [tenantId]
    );
    return rowCount ?? 0;
  },

  async getStats(tenantId: string): Promise<EscalationStats> {
    const [totalResult, unresolvedResult, byTypeResult, topReasonsResult] = await Promise.all([
      pool.query<{ count: string }>('SELECT COUNT(*) as count FROM escalations WHERE tenant_id = $1', [tenantId]),
      pool.query<{ count: string }>('SELECT COUNT(*) as count FROM escalations WHERE tenant_id = $1 AND resolved = false', [tenantId]),
      pool.query<{ escalation_type: EscalationType; count: string }>(
        'SELECT escalation_type, COUNT(*) as count FROM escalations WHERE tenant_id = $1 GROUP BY escalation_type ORDER BY count DESC',
        [tenantId]
      ),
      pool.query<{ reason: string; count: string; escalation_type: EscalationType }>(
        `SELECT reason, COUNT(*) as count, escalation_type FROM escalations
         WHERE tenant_id = $1 GROUP BY reason, escalation_type ORDER BY count DESC LIMIT 10`,
        [tenantId]
      ),
    ]);

    return {
      total: parseInt(totalResult.rows[0]?.count ?? '0', 10),
      unresolved: parseInt(unresolvedResult.rows[0]?.count ?? '0', 10),
      by_type: byTypeResult.rows.map(r => ({ escalation_type: r.escalation_type, count: parseInt(r.count, 10) })),
      top_reasons: topReasonsResult.rows.map(r => ({
        reason: r.reason,
        count: parseInt(r.count, 10),
        escalation_type: r.escalation_type,
      })),
    };
  },
};
