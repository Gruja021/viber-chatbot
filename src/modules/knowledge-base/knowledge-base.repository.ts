import { pool } from '../../config/database';
import { KnowledgeBaseEntry, CreateKBInput, UpdateKBInput } from './knowledge-base.types';

export const knowledgeBaseRepository = {
  async findByTenantId(
    tenantId: string,
    options: { search?: string; limit?: number; offset?: number } = {}
  ): Promise<KnowledgeBaseEntry[]> {
    const conditions = ['tenant_id = $1'];
    const values: unknown[] = [tenantId];
    let idx = 2;

    if (options.search) {
      conditions.push(`to_tsvector('simple', question || ' ' || answer) @@ plainto_tsquery('simple', $${idx++})`);
      values.push(options.search);
    }

    const limit = options.limit || 50;
    const offset = options.offset || 0;

    const { rows } = await pool.query<KnowledgeBaseEntry>(
      `SELECT * FROM knowledge_base WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC LIMIT $${idx++} OFFSET $${idx}`,
      [...values, limit, offset]
    );
    return rows;
  },

  async findById(id: string): Promise<KnowledgeBaseEntry | null> {
    const { rows } = await pool.query<KnowledgeBaseEntry>(
      'SELECT * FROM knowledge_base WHERE id = $1',
      [id]
    );
    return rows[0] || null;
  },

  async create(tenantId: string, input: CreateKBInput): Promise<KnowledgeBaseEntry> {
    const { rows } = await pool.query<KnowledgeBaseEntry>(
      `INSERT INTO knowledge_base (tenant_id, question, answer, keywords, is_active)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [tenantId, input.question, input.answer, input.keywords || [], input.is_active ?? true]
    );
    return rows[0];
  },

  async update(id: string, input: UpdateKBInput): Promise<KnowledgeBaseEntry | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.question !== undefined) {
      fields.push(`question = $${idx++}`);
      values.push(input.question);
    }
    if (input.answer !== undefined) {
      fields.push(`answer = $${idx++}`);
      values.push(input.answer);
    }
    if (input.keywords !== undefined) {
      fields.push(`keywords = $${idx++}`);
      values.push(input.keywords);
    }
    if (input.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(input.is_active);
    }

    if (fields.length === 0) return this.findById(id);

    fields.push(`updated_at = NOW()`);
    values.push(id);

    const { rows } = await pool.query<KnowledgeBaseEntry>(
      `UPDATE knowledge_base SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );
    return rows[0] || null;
  },

  async delete(id: string): Promise<boolean> {
    const result = await pool.query('DELETE FROM knowledge_base WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
  },

  async searchRelevant(tenantId: string, query: string, limit: number = 5): Promise<KnowledgeBaseEntry[]> {
    const { rows } = await pool.query<KnowledgeBaseEntry>(
      `SELECT *,
         COALESCE(
           NULLIF(ts_rank(to_tsvector('simple', question || ' ' || answer), plainto_tsquery('simple', $2)), 0),
           0.1
         ) as rank
       FROM knowledge_base
       WHERE tenant_id = $1 AND is_active = true
         AND (
           to_tsvector('simple', question || ' ' || answer) @@ plainto_tsquery('simple', $2)
           OR EXISTS (SELECT 1 FROM unnest(keywords) kw WHERE POSITION(LOWER(kw) IN LOWER($2)) > 0)
         )
       ORDER BY rank DESC
       LIMIT $3`,
      [tenantId, query, limit]
    );
    return rows;
  },

  async incrementUsageCount(id: string): Promise<void> {
    await pool.query(
      'UPDATE knowledge_base SET usage_count = usage_count + 1 WHERE id = $1',
      [id]
    );
  },
};
