import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../../app';
import { tenantUserService } from '../../tenant-user/tenant-user.service';
import { tenantUserRepository } from '../../tenant-user/tenant-user.repository';
import { tenantService } from '../../tenant/tenant.service';
import { escalationService } from '../../escalation/escalation.service';
import { escalationRepository } from '../../escalation/escalation.repository';
import { knowledgeBaseService } from '../../knowledge-base/knowledge-base.service';
import { knowledgeBaseRepository } from '../../knowledge-base/knowledge-base.repository';
import { analyticsService } from '../../analytics/analytics.service';
import { env } from '../../../config/env';

jest.mock('../../tenant-user/tenant-user.service');
jest.mock('../../tenant-user/tenant-user.repository');
jest.mock('../../tenant/tenant.service');
jest.mock('../../escalation/escalation.service');
jest.mock('../../escalation/escalation.repository');
jest.mock('../../knowledge-base/knowledge-base.service');
jest.mock('../../knowledge-base/knowledge-base.repository');
jest.mock('../../analytics/analytics.service');

const mockTenantUserService = tenantUserService as jest.Mocked<typeof tenantUserService>;
const mockTenantUserRepo = tenantUserRepository as jest.Mocked<typeof tenantUserRepository>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;
const mockEscalationService = escalationService as jest.Mocked<typeof escalationService>;
const mockEscalationRepo = escalationRepository as jest.Mocked<typeof escalationRepository>;
const mockKBService = knowledgeBaseService as jest.Mocked<typeof knowledgeBaseService>;
const mockKBRepo = knowledgeBaseRepository as jest.Mocked<typeof knowledgeBaseRepository>;
const mockAnalyticsService = analyticsService as jest.Mocked<typeof analyticsService>;

function makeToken(payload: { userId: string; tenantId: string; email: string; type: string }): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '1h' });
}

const tenantPayload = { userId: 'u-1', tenantId: 't-1', email: 'user@test.com', type: 'tenant_portal' as const };
const TENANT_TOKEN = `Bearer ${makeToken(tenantPayload)}`;

describe('portal.routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // --- Forgot Password ---
  describe('POST /api/portal/forgot-password', () => {
    it('returns 400 when fields missing', async () => {
      const res = await request(app).post('/api/portal/forgot-password').send({});
      expect(res.status).toBe(400);
    });

    it('returns 400 when slug is non-string', async () => {
      const res = await request(app).post('/api/portal/forgot-password').send({
        slug: 123, email: 'a@b.com',
      });
      expect(res.status).toBe(400);
    });

    it('returns 400 when email is non-string', async () => {
      const res = await request(app).post('/api/portal/forgot-password').send({
        slug: 'test', email: ['a@b.com'],
      });
      expect(res.status).toBe(400);
    });

    it('returns 200 even when slug is invalid (no enumeration)', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);

      const res = await request(app).post('/api/portal/forgot-password').send({
        slug: 'bad-slug', email: 'a@b.com',
      });
      expect(res.status).toBe(200);
      expect(res.body.message).toContain('reset link');
    });

    it('does not call requestPasswordReset when slug is invalid', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);

      await request(app).post('/api/portal/forgot-password').send({
        slug: 'bad-slug', email: 'a@b.com',
      });

      expect(mockTenantUserService.requestPasswordReset).not.toHaveBeenCalled();
    });

    it('returns same response message for valid and invalid slugs', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);
      const invalidRes = await request(app).post('/api/portal/forgot-password').send({
        slug: 'bad-slug', email: 'a@b.com',
      });

      mockTenantService.getBySlug.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);
      mockTenantUserService.requestPasswordReset.mockResolvedValue(undefined);
      const validRes = await request(app).post('/api/portal/forgot-password').send({
        slug: 'test', email: 'a@b.com',
      });

      expect(invalidRes.body.message).toBe(validRes.body.message);
    });

    it('returns 200 and calls requestPasswordReset when tenant exists', async () => {
      mockTenantService.getBySlug.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);
      mockTenantUserService.requestPasswordReset.mockResolvedValue(undefined);

      const res = await request(app).post('/api/portal/forgot-password').send({
        slug: 'test', email: 'a@b.com',
      });
      expect(res.status).toBe(200);
      expect(mockTenantUserService.requestPasswordReset).toHaveBeenCalledWith('t-1', 'a@b.com', 'Test', 'test');
    });

    it('passes firm_name to requestPasswordReset', async () => {
      mockTenantService.getBySlug.mockResolvedValue({ id: 't-2', slug: 'acme', firm_name: 'Acme Corp' } as any);
      mockTenantUserService.requestPasswordReset.mockResolvedValue(undefined);

      await request(app).post('/api/portal/forgot-password').send({
        slug: 'acme', email: 'user@acme.com',
      });

      expect(mockTenantUserService.requestPasswordReset).toHaveBeenCalledWith('t-2', 'user@acme.com', 'Acme Corp', 'acme');
    });

    it('ignores extra fields in request body (mass assignment protection)', async () => {
      mockTenantService.getBySlug.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);
      mockTenantUserService.requestPasswordReset.mockResolvedValue(undefined);

      const res = await request(app).post('/api/portal/forgot-password').send({
        slug: 'test', email: 'a@b.com', isAdmin: true, role: 'superuser',
      });
      expect(res.status).toBe(200);
      // Only slug, email, firm_name, slug passed to service
      expect(mockTenantUserService.requestPasswordReset).toHaveBeenCalledWith('t-1', 'a@b.com', 'Test', 'test');
    });
  });

  // --- Reset Password ---
  describe('POST /api/portal/reset-password', () => {
    // Valid 64-char hex token (matches /^[a-f0-9]{64}$/)
    const validToken = 'a'.repeat(64);

    it('returns 400 when fields missing', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({});
      expect(res.status).toBe(400);
    });

    it('returns 400 when only token provided', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({ token: validToken });
      expect(res.status).toBe(400);
    });

    it('returns 400 when only password provided', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({ password: 'newpass123' });
      expect(res.status).toBe(400);
    });

    it('returns 400 when token is non-string', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: 123, password: 'newpassword123',
      });
      expect(res.status).toBe(400);
    });

    it('returns 400 for invalid token format (not 64 hex chars)', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: 'short-invalid', password: 'newpassword123',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid reset token format');
    });

    it('returns 400 for 64-char token with non-hex characters', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: 'g' + 'a'.repeat(63), password: 'newpassword123',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid reset token format');
    });

    it('returns 400 for empty string token', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: '', password: 'newpassword123',
      });
      expect(res.status).toBe(400);
    });

    it('returns 400 for token with uppercase hex chars', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: 'A'.repeat(64), password: 'newpassword123',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid reset token format');
    });

    it('returns 400 when password is 7 characters (below minimum)', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: '1234567',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('8 characters');
    });

    it('accepts password of exactly 8 characters', async () => {
      mockTenantUserService.resetPassword.mockResolvedValue(true);

      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: '12345678',
      });
      expect(res.status).toBe(200);
    });

    it('accepts password of exactly 128 characters', async () => {
      mockTenantUserService.resetPassword.mockResolvedValue(true);

      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'x'.repeat(128),
      });
      expect(res.status).toBe(200);
    });

    it('forwards whitespace-only password to service (route does not trim)', async () => {
      mockTenantUserService.resetPassword.mockResolvedValue(true);

      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: '        ', // 8 spaces
      });
      // Route validates length only; trimming/rejection is a service concern
      expect(res.status).toBe(200);
      expect(mockTenantUserService.resetPassword).toHaveBeenCalledWith(validToken, '        ');
    });

    it('returns 400 when password too short', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'short',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('8 characters');
    });

    it('returns 400 when password too long', async () => {
      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'x'.repeat(129),
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Password too long');
    });

    it('returns 400 for invalid token', async () => {
      mockTenantUserService.resetPassword.mockResolvedValue(false);

      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'newpassword123',
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('expired');
    });

    it('returns 200 on successful reset', async () => {
      mockTenantUserService.resetPassword.mockResolvedValue(true);

      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'newpassword123',
      });
      expect(res.status).toBe(200);
      expect(res.body.message).toContain('successfully');
    });

    it('passes token and password to service', async () => {
      mockTenantUserService.resetPassword.mockResolvedValue(true);

      await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'newSecurePass1',
      });

      expect(mockTenantUserService.resetPassword).toHaveBeenCalledWith(validToken, 'newSecurePass1');
    });

    it('returns 500 when resetPassword throws', async () => {
      mockTenantUserService.resetPassword.mockRejectedValue(new Error('DB down'));

      const res = await request(app).post('/api/portal/reset-password').send({
        token: validToken, password: 'newpassword123',
      });
      expect(res.status).toBe(500);
    });
  });

  describe('POST /api/portal/forgot-password error propagation', () => {
    it('returns 500 when requestPasswordReset throws', async () => {
      mockTenantService.getBySlug.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);
      mockTenantUserService.requestPasswordReset.mockRejectedValue(new Error('DB down'));

      const res = await request(app).post('/api/portal/forgot-password').send({
        slug: 'test', email: 'a@b.com',
      });
      expect(res.status).toBe(500);
    });
  });

  // --- Login ---
  describe('POST /api/portal/login', () => {
    it('returns 400 when fields missing', async () => {
      const res = await request(app).post('/api/portal/login').send({});
      expect(res.status).toBe(400);
    });

    it('returns 401 for invalid slug', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);

      const res = await request(app).post('/api/portal/login').send({
        slug: 'bad-slug', email: 'a@b.com', password: 'pass',
      });
      expect(res.status).toBe(401);
    });

    it('returns 401 for invalid credentials', async () => {
      mockTenantService.getBySlug.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);
      mockTenantUserService.authenticate.mockResolvedValue(null);

      const res = await request(app).post('/api/portal/login').send({
        slug: 'test', email: 'a@b.com', password: 'wrong',
      });
      expect(res.status).toBe(401);
    });

    it('returns 400 for password too long', async () => {
      const res = await request(app).post('/api/portal/login').send({
        slug: 'test', email: 'a@b.com', password: 'x'.repeat(129),
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Password too long');
    });

    it('returns token on successful login', async () => {
      mockTenantService.getBySlug.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);
      mockTenantUserService.authenticate.mockResolvedValue({
        token: 'jwt-token',
        user: {
          id: 'u-1', tenant_id: 't-1', email: 'a@b.com', name: 'User',
          is_active: true, created_at: new Date(), updated_at: new Date(),
        },
      });

      const res = await request(app).post('/api/portal/login').send({
        slug: 'test', email: 'a@b.com', password: 'correct',
      });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token', 'jwt-token');
      expect(res.body).toHaveProperty('firm_name', 'Test');
      expect(res.body).toHaveProperty('user_id', 'u-1');
    });
  });

  // --- Change Password ---
  describe('POST /api/portal/change-password', () => {
    it('returns 401 without token', async () => {
      const res = await request(app).post('/api/portal/change-password').send({
        current_password: 'old', new_password: 'newpass123',
      });
      expect(res.status).toBe(401);
    });

    it('returns 400 when fields missing', async () => {
      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({});
      expect(res.status).toBe(400);
    });

    it('returns 400 when current_password missing', async () => {
      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ new_password: 'newpass123' });
      expect(res.status).toBe(400);
    });

    it('returns 400 when new_password missing', async () => {
      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass' });
      expect(res.status).toBe(400);
    });

    it('returns 400 when new_password too short', async () => {
      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: 'short' });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('8 characters');
    });

    it('returns 400 when new_password too long', async () => {
      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: 'x'.repeat(129) });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Password too long');
    });

    it('returns 401 when current password is wrong', async () => {
      mockTenantUserService.changePassword.mockRejectedValue(new Error('Invalid current password'));

      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'wrong', new_password: 'newpass123' });
      expect(res.status).toBe(401);
      expect(res.body.error).toContain('incorrect');
    });

    it('returns 200 on successful password change', async () => {
      mockTenantUserService.changePassword.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: 'newpass123' });
      expect(res.status).toBe(200);
      expect(res.body.message).toContain('successfully');
    });

    it('passes userId from token to service', async () => {
      mockTenantUserService.changePassword.mockResolvedValue(undefined);

      await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: 'newpass123' });

      expect(mockTenantUserService.changePassword).toHaveBeenCalledWith('u-1', 'oldpass', 'newpass123');
    });

    it('returns 500 when service throws unexpected error', async () => {
      mockTenantUserService.changePassword.mockRejectedValue(new Error('DB down'));

      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: 'newpass123' });
      expect(res.status).toBe(500);
    });

    it('accepts new_password of exactly 8 characters', async () => {
      mockTenantUserService.changePassword.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: '12345678' });
      expect(res.status).toBe(200);
    });

    it('accepts new_password of exactly 128 characters', async () => {
      mockTenantUserService.changePassword.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/portal/change-password')
        .set('Authorization', TENANT_TOKEN)
        .send({ current_password: 'oldpass', new_password: 'x'.repeat(128) });
      expect(res.status).toBe(200);
    });
  });

  // --- Protected routes ---
  describe('GET /api/portal/me', () => {
    it('returns 401 without token', async () => {
      const res = await request(app).get('/api/portal/me');
      expect(res.status).toBe(401);
    });

    it('returns user and tenant info', async () => {
      mockTenantUserService.getUserById.mockResolvedValue({
        id: 'u-1', tenant_id: 't-1', email: 'user@test.com', name: 'User',
        is_active: true, created_at: new Date(), updated_at: new Date(),
      });
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1', slug: 'test', firm_name: 'Test' } as any);

      const res = await request(app)
        .get('/api/portal/me')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('user@test.com');
      expect(res.body.tenant.firm_name).toBe('Test');
    });

    it('returns 404 when user not found', async () => {
      mockTenantUserService.getUserById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/portal/me')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(404);
    });
  });

  // --- Escalations ---
  describe('GET /api/portal/escalations', () => {
    it('returns 401 without token', async () => {
      const res = await request(app).get('/api/portal/escalations');
      expect(res.status).toBe(401);
    });

    it('returns escalations for tenant', async () => {
      mockEscalationService.getEscalations.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/portal/escalations')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(mockEscalationService.getEscalations).toHaveBeenCalledWith('t-1', expect.any(Object));
    });

    it('passes resolved filter', async () => {
      mockEscalationService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/portal/escalations?resolved=false')
        .set('Authorization', TENANT_TOKEN);

      expect(mockEscalationService.getEscalations).toHaveBeenCalledWith('t-1', {
        resolved: false, limit: 50, offset: 0,
      });
    });

    it('returns 400 for invalid pagination', async () => {
      const res = await request(app)
        .get('/api/portal/escalations?limit=-1')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(400);
    });

    it('passes types filter', async () => {
      mockEscalationService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/portal/escalations?types=ai_escalation,off_hours')
        .set('Authorization', TENANT_TOKEN);

      expect(mockEscalationService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({
        types: ['ai_escalation', 'off_hours'],
      }));
    });

    it('returns 400 for invalid escalation type', async () => {
      const res = await request(app)
        .get('/api/portal/escalations?types=ai_escalation,invalid_type')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('invalid_type');
    });

    it('passes single type filter', async () => {
      mockEscalationService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/portal/escalations?types=handover_keyword')
        .set('Authorization', TENANT_TOKEN);

      expect(mockEscalationService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({
        types: ['handover_keyword'],
      }));
    });

    it('combines types with resolved filter', async () => {
      mockEscalationService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/portal/escalations?types=ai_escalation,off_hours&resolved=false')
        .set('Authorization', TENANT_TOKEN);

      expect(mockEscalationService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({
        types: ['ai_escalation', 'off_hours'],
        resolved: false,
      }));
    });

    it('passes undefined types when not provided', async () => {
      mockEscalationService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/portal/escalations')
        .set('Authorization', TENANT_TOKEN);

      expect(mockEscalationService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({
        types: undefined,
      }));
    });
  });

  describe('GET /api/portal/escalations/stats', () => {
    it('returns stats for tenant', async () => {
      mockEscalationService.getStats.mockResolvedValue({
        total: 5, unresolved: 2, by_type: [], top_reasons: [],
      });

      const res = await request(app)
        .get('/api/portal/escalations/stats')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(5);
    });
  });

  describe('DELETE /api/portal/escalations/resolved', () => {
    it('returns 200 with deleted count', async () => {
      mockEscalationService.deleteResolved.mockResolvedValue(3);

      const res = await request(app)
        .delete('/api/portal/escalations/resolved')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(res.body.deleted).toBe(3);
      expect(mockEscalationService.deleteResolved).toHaveBeenCalledWith('t-1');
    });

    it('returns 401 without token', async () => {
      const res = await request(app).delete('/api/portal/escalations/resolved');
      expect(res.status).toBe(401);
    });

    it('returns 0 when no resolved escalations', async () => {
      mockEscalationService.deleteResolved.mockResolvedValue(0);

      const res = await request(app)
        .delete('/api/portal/escalations/resolved')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(res.body.deleted).toBe(0);
    });

    it('handles service error gracefully', async () => {
      mockEscalationService.deleteResolved.mockRejectedValue(new Error('DB error'));

      const res = await request(app)
        .delete('/api/portal/escalations/resolved')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('DELETE /api/portal/escalations/:eid', () => {
    it('returns 204 on successful delete', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-1' } as any);
      mockEscalationService.deleteEscalation.mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(204);
      expect(mockEscalationService.deleteEscalation).toHaveBeenCalledWith('e-1');
    });

    it('returns 404 for escalation from different tenant', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-other' } as any);

      const res = await request(app)
        .delete('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent escalation', async () => {
      mockEscalationRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/portal/escalations/e-999')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(404);
    });

    it('returns 401 without token', async () => {
      const res = await request(app).delete('/api/portal/escalations/e-1');
      expect(res.status).toBe(401);
    });

    it('does not call deleteEscalation when not found', async () => {
      mockEscalationRepo.findById.mockResolvedValue(null);

      await request(app)
        .delete('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN);

      expect(mockEscalationService.deleteEscalation).not.toHaveBeenCalled();
    });

    it('handles service error gracefully', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-1' } as any);
      mockEscalationService.deleteEscalation.mockRejectedValue(new Error('delete failed'));

      const res = await request(app)
        .delete('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('PATCH /api/portal/escalations/:eid', () => {
    it('returns 404 for escalation from different tenant', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-other' } as any);

      const res = await request(app)
        .patch('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN)
        .send({});

      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent escalation', async () => {
      mockEscalationRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .patch('/api/portal/escalations/e-999')
        .set('Authorization', TENANT_TOKEN)
        .send({});

      expect(res.status).toBe(404);
    });

    it('returns 404 when markResolved returns null', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-1' } as any);
      mockEscalationService.markResolved.mockResolvedValue(null);

      const res = await request(app)
        .patch('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN)
        .send({});

      expect(res.status).toBe(404);
    });

    it('resolves escalation', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-1' } as any);
      mockEscalationService.markResolved.mockResolvedValue({ id: 'e-1', resolved: true } as any);

      const res = await request(app)
        .patch('/api/portal/escalations/e-1')
        .set('Authorization', TENANT_TOKEN)
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.resolved).toBe(true);
    });
  });

  // --- Knowledge Base ---
  describe('GET /api/portal/knowledge-base', () => {
    it('returns KB entries for tenant', async () => {
      mockKBService.getEntries.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/portal/knowledge-base')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(mockKBService.getEntries).toHaveBeenCalledWith('t-1', expect.any(Object));
    });
  });

  describe('POST /api/portal/knowledge-base', () => {
    it('returns 400 without required fields', async () => {
      const res = await request(app)
        .post('/api/portal/knowledge-base')
        .set('Authorization', TENANT_TOKEN)
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 400 when question exceeds 5000 characters', async () => {
      const res = await request(app)
        .post('/api/portal/knowledge-base')
        .set('Authorization', TENANT_TOKEN)
        .send({ question: 'x'.repeat(5001), answer: 'A' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('5000');
    });

    it('returns 400 when answer exceeds 5000 characters', async () => {
      const res = await request(app)
        .post('/api/portal/knowledge-base')
        .set('Authorization', TENANT_TOKEN)
        .send({ question: 'Q', answer: 'x'.repeat(5001) });

      expect(res.status).toBe(400);
    });

    it('creates KB entry', async () => {
      mockKBService.createEntry.mockResolvedValue({ id: 'kb-1', question: 'Q', answer: 'A' } as any);

      const res = await request(app)
        .post('/api/portal/knowledge-base')
        .set('Authorization', TENANT_TOKEN)
        .send({ question: 'Q', answer: 'A' });

      expect(res.status).toBe(201);
    });
  });

  describe('POST /api/portal/knowledge-base/from-escalation', () => {
    it('returns 400 without required fields', async () => {
      const res = await request(app)
        .post('/api/portal/knowledge-base/from-escalation')
        .set('Authorization', TENANT_TOKEN)
        .send({ question: 'Q' });

      expect(res.status).toBe(400);
    });

    it('returns 404 for escalation from different tenant', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-other' } as any);

      const res = await request(app)
        .post('/api/portal/knowledge-base/from-escalation')
        .set('Authorization', TENANT_TOKEN)
        .send({ escalation_id: 'e-1', question: 'Q', answer: 'A' });

      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent escalation', async () => {
      mockEscalationRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/portal/knowledge-base/from-escalation')
        .set('Authorization', TENANT_TOKEN)
        .send({ escalation_id: 'e-999', question: 'Q', answer: 'A' });

      expect(res.status).toBe(404);
    });

    it('returns 400 when question exceeds 5000 characters', async () => {
      const res = await request(app)
        .post('/api/portal/knowledge-base/from-escalation')
        .set('Authorization', TENANT_TOKEN)
        .send({ escalation_id: 'e-1', question: 'x'.repeat(5001), answer: 'A' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('5000');
    });

    it('creates KB entry from escalation', async () => {
      mockEscalationRepo.findById.mockResolvedValue({ id: 'e-1', tenant_id: 't-1' } as any);
      mockKBService.createFromEscalation.mockResolvedValue({ id: 'kb-1', question: 'Q', answer: 'A' } as any);

      const res = await request(app)
        .post('/api/portal/knowledge-base/from-escalation')
        .set('Authorization', TENANT_TOKEN)
        .send({ escalation_id: 'e-1', question: 'Q', answer: 'A' });

      expect(res.status).toBe(201);
      expect(mockKBService.createFromEscalation).toHaveBeenCalledWith('t-1', 'e-1', expect.any(Object));
    });
  });

  describe('GET /api/portal/knowledge-base pagination', () => {
    it('returns 400 for invalid pagination', async () => {
      const res = await request(app)
        .get('/api/portal/knowledge-base?limit=0')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(400);
    });

    it('passes search query param', async () => {
      mockKBService.getEntries.mockResolvedValue([]);

      await request(app)
        .get('/api/portal/knowledge-base?search=test')
        .set('Authorization', TENANT_TOKEN);

      expect(mockKBService.getEntries).toHaveBeenCalledWith('t-1', {
        search: 'test', limit: 50, offset: 0,
      });
    });
  });

  describe('PUT /api/portal/knowledge-base/:kbId', () => {
    it('returns 404 for entry from different tenant', async () => {
      mockKBRepo.findById.mockResolvedValue({ id: 'kb-1', tenant_id: 't-other' } as any);

      const res = await request(app)
        .put('/api/portal/knowledge-base/kb-1')
        .set('Authorization', TENANT_TOKEN)
        .send({ answer: 'Updated' });

      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent entry', async () => {
      mockKBRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .put('/api/portal/knowledge-base/kb-999')
        .set('Authorization', TENANT_TOKEN)
        .send({ answer: 'Updated' });

      expect(res.status).toBe(404);
    });

    it('returns 404 when updateEntry returns null', async () => {
      mockKBRepo.findById.mockResolvedValue({ id: 'kb-1', tenant_id: 't-1' } as any);
      mockKBService.updateEntry.mockResolvedValue(null);

      const res = await request(app)
        .put('/api/portal/knowledge-base/kb-1')
        .set('Authorization', TENANT_TOKEN)
        .send({ answer: 'Updated' });

      expect(res.status).toBe(404);
    });

    it('returns 400 when question exceeds 5000 characters on update', async () => {
      mockKBRepo.findById.mockResolvedValue({ id: 'kb-1', tenant_id: 't-1' } as any);

      const res = await request(app)
        .put('/api/portal/knowledge-base/kb-1')
        .set('Authorization', TENANT_TOKEN)
        .send({ question: 'x'.repeat(5001) });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('5000');
    });

    it('updates KB entry', async () => {
      mockKBRepo.findById.mockResolvedValue({ id: 'kb-1', tenant_id: 't-1' } as any);
      mockKBService.updateEntry.mockResolvedValue({ id: 'kb-1', answer: 'Updated' } as any);

      const res = await request(app)
        .put('/api/portal/knowledge-base/kb-1')
        .set('Authorization', TENANT_TOKEN)
        .send({ answer: 'Updated' });

      expect(res.status).toBe(200);
    });
  });

  describe('DELETE /api/portal/knowledge-base/:kbId', () => {
    it('returns 404 for entry from different tenant', async () => {
      mockKBRepo.findById.mockResolvedValue({ id: 'kb-1', tenant_id: 't-other' } as any);

      const res = await request(app)
        .delete('/api/portal/knowledge-base/kb-1')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent entry', async () => {
      mockKBRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/portal/knowledge-base/kb-999')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(404);
    });

    it('deletes KB entry', async () => {
      mockKBRepo.findById.mockResolvedValue({ id: 'kb-1', tenant_id: 't-1' } as any);
      mockKBService.deleteEntry.mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/portal/knowledge-base/kb-1')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(204);
    });
  });

  // --- Analytics ---
  describe('GET /api/portal/analytics', () => {
    it('returns analytics dashboard', async () => {
      mockAnalyticsService.getDashboard.mockResolvedValue({ period: '30d', summary: {} } as any);

      const res = await request(app)
        .get('/api/portal/analytics')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(mockAnalyticsService.getDashboard).toHaveBeenCalledWith('t-1', '30d');
    });

    it('respects period query param', async () => {
      mockAnalyticsService.getDashboard.mockResolvedValue({ period: '7d', summary: {} } as any);

      const res = await request(app)
        .get('/api/portal/analytics?period=7d')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(mockAnalyticsService.getDashboard).toHaveBeenCalledWith('t-1', '7d');
    });

    it('defaults to 30d for invalid period', async () => {
      mockAnalyticsService.getDashboard.mockResolvedValue({ period: '30d', summary: {} } as any);

      await request(app)
        .get('/api/portal/analytics?period=invalid')
        .set('Authorization', TENANT_TOKEN);

      expect(mockAnalyticsService.getDashboard).toHaveBeenCalledWith('t-1', '30d');
    });
  });

  describe('GET /api/portal/analytics/summary', () => {
    it('returns analytics summary', async () => {
      mockAnalyticsService.getSummary.mockResolvedValue({ total_conversations: 10 } as any);

      const res = await request(app)
        .get('/api/portal/analytics/summary')
        .set('Authorization', TENANT_TOKEN);

      expect(res.status).toBe(200);
      expect(mockAnalyticsService.getSummary).toHaveBeenCalledWith('t-1', '30d');
    });
  });
});
