import request from 'supertest';
import { app } from '../../../app';
import { escalationService } from '../escalation.service';
import { escalationRepository } from '../escalation.repository';
import { tenantService } from '../../tenant/tenant.service';
import { EscalationStats } from '../escalation.types';

jest.mock('../escalation.service');
jest.mock('../escalation.repository');
jest.mock('../../tenant/tenant.service');

const mockService = escalationService as jest.Mocked<typeof escalationService>;
const mockRepo = escalationRepository as jest.Mocked<typeof escalationRepository>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;

const AUTH_HEADER = 'Bearer test-admin-token';

const mockEscalation = {
  id: 'e-1',
  tenant_id: 't-1',
  conversation_id: 'conv-1',
  escalation_type: 'ai_escalation' as const,
  reason: 'Cannot answer question about returns',
  user_message: 'What is your return policy?',
  resolved: false,
  resolved_at: null,
  knowledge_base_entry_id: null,
  created_at: new Date('2024-01-01'),
};

describe('escalation.routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTenantService.getPublicById.mockResolvedValue({ id: 't-1', slug: 'test' } as any);
  });

  describe('GET /api/tenants/:id/escalations', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/tenants/t-1/escalations');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tenants/t-1/escalations')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('returns 200 with escalations list', async () => {
      mockService.getEscalations.mockResolvedValue([mockEscalation]);

      const res = await request(app)
        .get('/api/tenants/t-1/escalations')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].escalation_type).toBe('ai_escalation');
    });

    it('returns 200 with empty list', async () => {
      mockService.getEscalations.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/tenants/t-1/escalations')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('passes resolved=false filter', async () => {
      mockService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/escalations?resolved=false')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({ resolved: false }));
    });

    it('passes resolved=true filter', async () => {
      mockService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/escalations?resolved=true')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({ resolved: true }));
    });

    it('passes pagination params', async () => {
      mockService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/escalations?limit=10&offset=20')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({ limit: 10, offset: 20 }));
    });

    it('combines resolved filter with pagination', async () => {
      mockService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/escalations?resolved=false&limit=5&offset=10')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({
        resolved: false,
        limit: 5,
        offset: 10,
      }));
    });

    it('handles service error gracefully', async () => {
      mockService.getEscalations.mockRejectedValue(new Error('DB down'));

      const res = await request(app)
        .get('/api/tenants/t-1/escalations')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });

    it('does not pass resolved when query param is absent', async () => {
      mockService.getEscalations.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/escalations')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEscalations).toHaveBeenCalledWith('t-1', expect.objectContaining({ resolved: undefined }));
    });
  });

  describe('GET /api/tenants/:id/escalations/stats', () => {
    it('returns 200 with stats', async () => {
      const mockStats = { total: 10, unresolved: 3, by_type: [], top_reasons: [] };
      mockService.getStats.mockResolvedValue(mockStats);

      const res = await request(app)
        .get('/api/tenants/t-1/escalations/stats')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(10);
      expect(res.body.unresolved).toBe(3);
    });

    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/tenants/t-1/escalations/stats');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tenants/t-1/escalations/stats')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('returns full stats structure', async () => {
      const mockStats: EscalationStats = {
        total: 50,
        unresolved: 20,
        by_type: [
          { escalation_type: 'ai_escalation', count: 30 },
          { escalation_type: 'handover_keyword', count: 20 },
        ],
        top_reasons: [
          { reason: 'Cannot answer', count: 25, escalation_type: 'ai_escalation' },
        ],
      };
      mockService.getStats.mockResolvedValue(mockStats);

      const res = await request(app)
        .get('/api/tenants/t-1/escalations/stats')
        .set('Authorization', AUTH_HEADER);

      expect(res.body.by_type).toHaveLength(2);
      expect(res.body.top_reasons).toHaveLength(1);
    });

    it('handles service error gracefully', async () => {
      mockService.getStats.mockRejectedValue(new Error('stats failed'));

      const res = await request(app)
        .get('/api/tenants/t-1/escalations/stats')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('DELETE /api/tenants/:id/escalations/resolved', () => {
    it('returns 200 with deleted count', async () => {
      mockService.deleteResolved.mockResolvedValue(3);

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/resolved')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.deleted).toBe(3);
      expect(mockService.deleteResolved).toHaveBeenCalledWith('t-1');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app).delete('/api/tenants/t-1/escalations/resolved');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/resolved')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('returns 0 when no resolved escalations', async () => {
      mockService.deleteResolved.mockResolvedValue(0);

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/resolved')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.deleted).toBe(0);
    });

    it('handles service error gracefully', async () => {
      mockService.deleteResolved.mockRejectedValue(new Error('DB error'));

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/resolved')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('DELETE /api/tenants/:id/escalations/:eid', () => {
    it('returns 204 on successful delete', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.deleteEscalation.mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(204);
      expect(mockService.deleteEscalation).toHaveBeenCalledWith('e-1');
    });

    it('returns 404 when escalation not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('returns 404 when escalation belongs to different tenant', async () => {
      mockRepo.findById.mockResolvedValue({ ...mockEscalation, tenant_id: 'other-tenant' });

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('returns 401 without auth', async () => {
      const res = await request(app).delete('/api/tenants/t-1/escalations/e-1');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('does not call deleteEscalation when not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      await request(app)
        .delete('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.deleteEscalation).not.toHaveBeenCalled();
    });

    it('handles service error gracefully', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.deleteEscalation.mockRejectedValue(new Error('delete failed'));

      const res = await request(app)
        .delete('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('PATCH /api/tenants/:id/escalations/:eid', () => {
    it('returns 404 when escalation not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(404);
    });

    it('returns 404 when escalation belongs to different tenant', async () => {
      mockRepo.findById.mockResolvedValue({ ...mockEscalation, tenant_id: 'other-tenant' });

      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(404);
    });

    it('returns 200 on success', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.markResolved.mockResolvedValue({ ...mockEscalation, resolved: true, resolved_at: new Date() });

      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.resolved).toBe(true);
    });

    it('passes knowledge_base_entry_id', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.markResolved.mockResolvedValue({ ...mockEscalation, resolved: true } as any);

      await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({ knowledge_base_entry_id: 'kb-1' });

      expect(mockService.markResolved).toHaveBeenCalledWith('e-1', 'kb-1');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .send({});
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(404);
    });

    it('returns 404 when service returns null', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.markResolved.mockResolvedValue(null);

      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(404);
    });

    it('handles service error gracefully', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.markResolved.mockRejectedValue(new Error('resolve failed'));

      const res = await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBeGreaterThanOrEqual(500);
    });

    it('does not call markResolved when escalation not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(mockService.markResolved).not.toHaveBeenCalled();
    });

    it('without knowledge_base_entry_id calls markResolved with undefined', async () => {
      mockRepo.findById.mockResolvedValue(mockEscalation);
      mockService.markResolved.mockResolvedValue({ ...mockEscalation, resolved: true } as any);

      await request(app)
        .patch('/api/tenants/t-1/escalations/e-1')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(mockService.markResolved).toHaveBeenCalledWith('e-1', undefined);
    });
  });
});
