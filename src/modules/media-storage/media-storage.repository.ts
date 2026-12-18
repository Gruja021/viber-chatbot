import { pool } from '../../config/database';

export interface MediaAttachment {
  id: string;
  tenant_id: string;
  chatwoot_account_id: number;
  chatwoot_conversation_id: number;
  chatwoot_message_id: number | null;
  file_size_bytes: number;
  file_name: string | null;
  mime_type: string | null;
  created_at: Date;
}

export const mediaStorageRepository = {
  async logAttachment(
    tenantId: string,
    chatwootAccountId: number,
    chatwootConversationId: number,
    chatwootMessageId: number | null,
    fileSizeBytes: number,
    fileName: string | null,
    mimeType: string | null
  ): Promise<MediaAttachment> {
    const { rows } = await pool.query<MediaAttachment>(
      `INSERT INTO media_attachments
        (tenant_id, chatwoot_account_id, chatwoot_conversation_id, chatwoot_message_id, file_size_bytes, file_name, mime_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [tenantId, chatwootAccountId, chatwootConversationId, chatwootMessageId, fileSizeBytes, fileName, mimeType]
    );
    return rows[0];
  },

  async getTenantUsageBytes(tenantId: string): Promise<number> {
    const { rows } = await pool.query<{ total: string | null }>(
      'SELECT SUM(file_size_bytes) AS total FROM media_attachments WHERE tenant_id = $1',
      [tenantId]
    );
    return parseInt(rows[0]?.total || '0', 10);
  },

  async getTotalUsageBytes(): Promise<number> {
    const { rows } = await pool.query<{ total: string | null }>(
      'SELECT SUM(file_size_bytes) AS total FROM media_attachments'
    );
    return parseInt(rows[0]?.total || '0', 10);
  },

  async getOldestAttachments(tenantId: string, limit: number): Promise<MediaAttachment[]> {
    const { rows } = await pool.query<MediaAttachment>(
      'SELECT * FROM media_attachments WHERE tenant_id = $1 ORDER BY created_at ASC LIMIT $2',
      [tenantId, limit]
    );
    return rows;
  },

  async deleteAttachmentRecord(id: string): Promise<void> {
    await pool.query('DELETE FROM media_attachments WHERE id = $1', [id]);
  },

  async getTenantsOrderedByUsage(): Promise<{ tenant_id: string; total_bytes: number }[]> {
    const { rows } = await pool.query<{ tenant_id: string; total_bytes: string }>(
      `SELECT tenant_id, SUM(file_size_bytes) AS total_bytes
       FROM media_attachments
       GROUP BY tenant_id
       ORDER BY total_bytes DESC`
    );
    return rows.map(r => ({ tenant_id: r.tenant_id, total_bytes: parseInt(r.total_bytes, 10) }));
  },

  async getUsagePerTenant(): Promise<{
    tenant_id: string;
    slug: string;
    firm_name: string;
    media_storage_quota_mb: number | null;
    used_bytes: number;
  }[]> {
    const { rows } = await pool.query<{
      tenant_id: string;
      slug: string;
      firm_name: string;
      media_storage_quota_mb: number | null;
      used_bytes: string;
    }>(
      `SELECT t.id AS tenant_id, t.slug, t.firm_name, t.media_storage_quota_mb,
              COALESCE(SUM(ma.file_size_bytes), 0) AS used_bytes
       FROM tenants t
       LEFT JOIN media_attachments ma ON ma.tenant_id = t.id
       GROUP BY t.id
       ORDER BY used_bytes DESC`
    );
    return rows.map(r => ({
      tenant_id: r.tenant_id,
      slug: r.slug,
      firm_name: r.firm_name,
      media_storage_quota_mb: r.media_storage_quota_mb,
      used_bytes: parseInt(r.used_bytes, 10),
    }));
  },

  async getTenantAttachmentCount(tenantId: string): Promise<number> {
    const { rows } = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM media_attachments WHERE tenant_id = $1',
      [tenantId]
    );
    return parseInt(rows[0]?.count || '0', 10);
  },
};
