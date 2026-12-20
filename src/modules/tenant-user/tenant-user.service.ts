import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { tenantUserRepository } from './tenant-user.repository';
import { emailService } from '../email/email.service';
import { TenantUser, TenantUserPublic, TenantAuthPayload, AuthResult } from './tenant-user.types';

const SALT_ROUNDS = 10;
const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const COOLDOWN_MS = 5 * 60 * 1000;   // 5 minutes
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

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

  async requestPasswordReset(tenantId: string, email: string, firmName: string, tenantSlug?: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();

    // Per-email cooldown: refuse if a token was issued less than COOLDOWN_MS ago
    // Threshold = now + (TOKEN_TTL - COOLDOWN). A token expiring after this was issued recently.
    const cooldownThreshold = new Date(Date.now() + TOKEN_TTL_MS - COOLDOWN_MS);
    const recentToken = await tenantUserRepository.hasRecentResetToken(tenantId, normalizedEmail, cooldownThreshold);
    if (recentToken) {
      logger.info(`Password reset cooldown active for: ${normalizedEmail} tenant ${tenantId}`);
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

    const saved = await tenantUserRepository.saveResetToken(tenantId, normalizedEmail, tokenHash, expiresAt);
    if (!saved) {
      // User not found — silently return to prevent email enumeration
      logger.debug(`Password reset requested for unknown account in tenant ${tenantId}`);
      return;
    }

    const baseUrl = env.APP_URL || env.CORS_ORIGIN;
    if (env.NODE_ENV === 'production' && (!baseUrl || baseUrl.includes('localhost'))) {
      // Don't send email with broken link in production — rollback token
      await tenantUserRepository.clearResetToken(tenantId, normalizedEmail);
      logger.error(`APP_URL not configured in production — reset email blocked for tenant ${tenantId}`);
      return;
    }
    const slugParam = tenantSlug ? `&slug=${encodeURIComponent(tenantSlug)}` : '';
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}${slugParam}`;

    const sent = await emailService.sendPasswordResetEmail(normalizedEmail, resetUrl, firmName);
    if (sent) {
      logger.info(`Password reset requested for: ${normalizedEmail} tenant ${tenantId}`);
    } else {
      // Rollback token so user isn't stuck in cooldown with no email
      await tenantUserRepository.clearResetToken(tenantId, normalizedEmail);
      logger.error(`Password reset email failed — token rolled back for: ${normalizedEmail} tenant ${tenantId}`);
    }
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await tenantUserRepository.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      throw new Error('Invalid current password');
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      throw new Error(`Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`);
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await tenantUserRepository.updatePassword(userId, passwordHash);
    logger.info(`Portal user changed password: ${user.email} tenant ${user.tenant_id}`);
  },

  async resetPassword(rawToken: string, newPassword: string): Promise<boolean> {
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      throw new Error(`Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`);
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    const userId = await tenantUserRepository.consumeResetToken(tokenHash, passwordHash);
    if (!userId) {
      logger.warn('Password reset attempted with invalid or expired token');
      return false;
    }

    logger.info(`Password reset completed for user ${userId}`);
    return true;
  },
};
