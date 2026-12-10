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
