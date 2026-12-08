import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { tenantUserRepository } from './tenant-user.repository';
import { TenantUser, TenantUserPublic, TenantAuthPayload, AuthResult } from './tenant-user.types';

const SALT_ROUNDS = 10;

function toPublic(user: TenantUser): TenantUserPublic {
  return {
    id: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    name: user.name,
    is_active: user.is_active,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export const tenantUserService = {
  async createUser(tenantId: string, email: string, password: string, name: string): Promise<TenantUserPublic> {
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await tenantUserRepository.create(tenantId, normalizedEmail, passwordHash, name.trim());
    logger.info(`Portal user created: ${normalizedEmail} for tenant ${tenantId}`);
    return toPublic(user);
  },

  async listUsers(tenantId: string): Promise<TenantUserPublic[]> {
    const users = await tenantUserRepository.findByTenantId(tenantId);
    return users.map(toPublic);
  },

  async deleteUser(id: string): Promise<boolean> {
    const result = await tenantUserRepository.delete(id);
    if (result) logger.info(`Portal user deleted: ${id}`);
    return result;
  },

  async authenticate(tenantId: string, email: string, password: string): Promise<AuthResult | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await tenantUserRepository.findByEmail(tenantId, normalizedEmail);
    if (!user || !user.is_active) {
      logger.warn(`Portal login failed (user not found/inactive): ${normalizedEmail} tenant ${tenantId}`);
      return null;
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      logger.warn(`Portal login failed (wrong password): ${normalizedEmail} tenant ${tenantId}`);
      return null;
    }

    const payload: TenantAuthPayload = {
      userId: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      type: 'tenant_portal',
    };

    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '24h' });
    logger.info(`Portal login success: ${normalizedEmail} tenant ${tenantId}`);
    return { token, user: toPublic(user) };
  },

  async getUserById(id: string): Promise<TenantUserPublic | null> {
    const user = await tenantUserRepository.findById(id);
    if (!user) return null;
    return toPublic(user);
  },
};
