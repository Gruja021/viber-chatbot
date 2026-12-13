import { pool } from '../../config/database';
import { TenantUser } from './tenant-user.types';

export const tenantUserRepository = {
  async findByEmail(tenantId: string, email: string): Promise<TenantUser | null> {
    const { rows } = await pool.query(
      'SELECT * FROM tenant_users WHERE tenant_id = $1 AND email = $2',
      [tenantId, email]
    );
    return rows[0] || null;
  },

  async findById(id: string): Promise<TenantUser | null> {
    const { rows } = await pool.query(
      'SELECT * FROM tenant_users WHERE id = $1',
      [id]
    );
    return rows[0] || null;
  },

  async findByTenantId(tenantId: string): Promise<TenantUser[]> {
    const { rows } = await pool.query(
      'SELECT * FROM tenant_users WHERE tenant_id = $1 ORDER BY created_at ASC',
      [tenantId]
    );
    return rows;
  },

  async create(tenantId: string, email: string, passwordHash: string, name: string): Promise<TenantUser> {
    const { rows } = await pool.query(
      `INSERT INTO tenant_users (tenant_id, email, password_hash, name)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [tenantId, email, passwordHash, name]
    );
    return rows[0];
  },

  async findByIdAndTenantId(id: string, tenantId: string): Promise<TenantUser | null> {
    const { rows } = await pool.query(
      'SELECT * FROM tenant_users WHERE id = $1 AND tenant_id = $2',
      [id, tenantId]
    );
    return rows[0] || null;
  },

  async delete(id: string): Promise<boolean> {
    const { rowCount } = await pool.query(
      'DELETE FROM tenant_users WHERE id = $1',
      [id]
    );
    return (rowCount ?? 0) > 0;
  },

  async saveResetToken(tenantId: string, email: string, tokenHash: string, expiresAt: Date): Promise<boolean> {
    const { rowCount } = await pool.query(
      `UPDATE tenant_users
       SET reset_token_hash = $1, reset_token_expires_at = $2
       WHERE tenant_id = $3 AND email = $4 AND is_active = true`,
      [tokenHash, expiresAt, tenantId, email]
    );
    return (rowCount ?? 0) > 0;
  },

  /** Check if a non-expired reset token was issued recently (before the cooldown threshold). */
  async hasRecentResetToken(tenantId: string, email: string, cooldownThreshold: Date): Promise<boolean> {
    const { rows } = await pool.query(
      `SELECT 1 FROM tenant_users
       WHERE tenant_id = $1 AND email = $2 AND is_active = true
         AND reset_token_expires_at > $3`,
      [tenantId, email, cooldownThreshold]
    );
    return rows.length > 0;
  },

  /** Clear a reset token so the user can retry immediately. */
  async clearResetToken(tenantId: string, email: string): Promise<void> {
    await pool.query(
      `UPDATE tenant_users SET reset_token_hash = NULL, reset_token_expires_at = NULL
       WHERE tenant_id = $1 AND email = $2`,
      [tenantId, email]
    );
  },

  async findByResetToken(tokenHash: string): Promise<TenantUser | null> {
    const { rows } = await pool.query(
      `SELECT * FROM tenant_users
       WHERE reset_token_hash = $1
         AND reset_token_expires_at > NOW()
         AND is_active = true`,
      [tokenHash]
    );
    return rows[0] || null;
  },

  /** Atomically consume a reset token and update the password in one query. */
  async consumeResetToken(tokenHash: string, passwordHash: string): Promise<string | null> {
    const { rows } = await pool.query(
      `UPDATE tenant_users
       SET password_hash = $2, reset_token_hash = NULL, reset_token_expires_at = NULL,
           password_changed_at = NOW(), updated_at = NOW()
       WHERE reset_token_hash = $1
         AND reset_token_expires_at > NOW()
         AND is_active = true
       RETURNING id`,
      [tokenHash, passwordHash]
    );
    return rows[0]?.id || null;
  },

  /** Get password_changed_at for session invalidation check. */
  async getPasswordChangedAt(userId: string): Promise<Date | null> {
    const { rows } = await pool.query(
      'SELECT password_changed_at FROM tenant_users WHERE id = $1',
      [userId]
    );
    return rows[0]?.password_changed_at || null;
  },

  async updatePassword(id: string, passwordHash: string): Promise<boolean> {
    const { rowCount } = await pool.query(
      `UPDATE tenant_users
       SET password_hash = $2, reset_token_hash = NULL, reset_token_expires_at = NULL,
           password_changed_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [id, passwordHash]
    );
    return (rowCount ?? 0) > 0;
  },
};
