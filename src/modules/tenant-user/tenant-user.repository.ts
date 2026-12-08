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
};
