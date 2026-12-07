import request from 'supertest';
import { app } from '../../../app';
import { knowledgeBaseService } from '../knowledge-base.service';
import { knowledgeBaseRepository } from '../knowledge-base.repository';
import { tenantService } from '../../tenant/tenant.service';

jest.mock('../knowledge-base.service');
jest.mock('../knowledge-base.repository');
jest.mock('../../tenant/tenant.service');

const mockService = knowledgeBaseService as jest.Mocked<typeof knowledgeBaseService>;
const mockRepo = knowledgeBaseRepository as jest.Mocked<typeof knowledgeBaseRepository>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;

const AUTH_HEADER = 'Bearer test-admin-token';

const mockEntry = {
  id: 'kb-1',
  tenant_id: 't-1',
  question: 'What is your return policy?',
  answer: '30 day returns.',
  keywords: ['return'],
  is_active: true,
  usage_count: 0,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

describe('knowledge-base.routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTenantService.getPublicById.mockResolvedValue({ id: 't-1', slug: 'test' } as any);
  });

  describe('GET /api/tenants/:id/knowledge-base', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/tenants/t-1/knowledge-base');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('returns 200 with entries', async () => {
      mockService.getEntries.mockResolvedValue([mockEntry]);

      const res = await request(app)
        .get('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].question).toBe('What is your return policy?');
    });

    it('returns 200 with empty list', async () => {
      mockService.getEntries.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('passes search query', async () => {
      mockService.getEntries.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/knowledge-base?search=return')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEntries).toHaveBeenCalledWith('t-1', expect.objectContaining({ search: 'return' }));
    });

    it('passes pagination params', async () => {
      mockService.getEntries.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/knowledge-base?limit=10&offset=20')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEntries).toHaveBeenCalledWith('t-1', expect.objectContaining({ limit: 10, offset: 20 }));
    });

    it('combines search with pagination', async () => {
      mockService.getEntries.mockResolvedValue([]);

      await request(app)
        .get('/api/tenants/t-1/knowledge-base?search=test&limit=5&offset=10')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getEntries).toHaveBeenCalledWith('t-1', expect.objectContaining({
        search: 'test',
        limit: 5,
        offset: 10,
      }));
    });

    it('handles service error gracefully', async () => {
      mockService.getEntries.mockRejectedValue(new Error('DB error'));

      const res = await request(app)
        .get('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('POST /api/tenants/:id/knowledge-base', () => {
    it('returns 400 when question missing', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'a' });

      expect(res.status).toBe(400);
    });

    it('returns 400 when answer missing', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER)
        .send({ question: 'test' });

      expect(res.status).toBe(400);
    });

    it('returns 400 when both missing', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 201 on success', async () => {
      mockService.createEntry.mockResolvedValue(mockEntry);

      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER)
        .send({ question: 'q', answer: 'a' });

      expect(res.status).toBe(201);
      expect(res.body.question).toBe('What is your return policy?');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .send({ question: 'q', answer: 'a' });
      expect(res.status).toBe(401);
    });

    it('handles service error gracefully', async () => {
      mockService.createEntry.mockRejectedValue(new Error('create failed'));

      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER)
        .send({ question: 'q', answer: 'a' });

      expect(res.status).toBeGreaterThanOrEqual(500);
    });

    it('passes body to service', async () => {
      mockService.createEntry.mockResolvedValue(mockEntry);

      await request(app)
        .post('/api/tenants/t-1/knowledge-base')
        .set('Authorization', AUTH_HEADER)
        .send({ question: 'q', answer: 'a', keywords: ['k1'] });

      expect(mockService.createEntry).toHaveBeenCalledWith('t-1', expect.objectContaining({
        question: 'q',
        answer: 'a',
        keywords: ['k1'],
      }));
    });
  });

  describe('POST /api/tenants/:id/knowledge-base/from-escalation', () => {
    it('returns 400 when escalation_id missing', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .set('Authorization', AUTH_HEADER)
        .send({ question: 'q', answer: 'a' });

      expect(res.status).toBe(400);
    });

    it('returns 400 when question missing', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .set('Authorization', AUTH_HEADER)
        .send({ escalation_id: 'e-1', answer: 'a' });

      expect(res.status).toBe(400);
    });

    it('returns 400 when answer missing', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .set('Authorization', AUTH_HEADER)
        .send({ escalation_id: 'e-1', question: 'q' });

      expect(res.status).toBe(400);
    });

    it('returns 201 on success', async () => {
      mockService.createFromEscalation.mockResolvedValue(mockEntry);

      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .set('Authorization', AUTH_HEADER)
        .send({ escalation_id: 'e-1', question: 'q', answer: 'a' });

      expect(res.status).toBe(201);
    });

    it('passes correct parameters to service', async () => {
      mockService.createFromEscalation.mockResolvedValue(mockEntry);

      await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .set('Authorization', AUTH_HEADER)
        .send({ escalation_id: 'e-1', question: 'q', answer: 'a' });

      expect(mockService.createFromEscalation).toHaveBeenCalledWith('t-1', 'e-1', expect.objectContaining({
        question: 'q',
        answer: 'a',
      }));
    });

    it('returns 401 without auth', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .send({ escalation_id: 'e-1', question: 'q', answer: 'a' });
      expect(res.status).toBe(401);
    });

    it('handles service error gracefully', async () => {
      mockService.createFromEscalation.mockRejectedValue(new Error('failed'));

      const res = await request(app)
        .post('/api/tenants/t-1/knowledge-base/from-escalation')
        .set('Authorization', AUTH_HEADER)
        .send({ escalation_id: 'e-1', question: 'q', answer: 'a' });

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('PUT /api/tenants/:id/knowledge-base/:kbId', () => {
    it('returns 404 when entry not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'updated' });

      expect(res.status).toBe(404);
    });

    it('returns 404 when entry belongs to different tenant', async () => {
      mockRepo.findById.mockResolvedValue({ ...mockEntry, tenant_id: 'other' });

      const res = await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'updated' });

      expect(res.status).toBe(404);
    });

    it('returns 200 on success', async () => {
      mockRepo.findById.mockResolvedValue(mockEntry);
      mockService.updateEntry.mockResolvedValue({ ...mockEntry, answer: 'updated' });

      const res = await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'updated' });

      expect(res.status).toBe(200);
    });

    it('returns 404 when updateEntry returns null', async () => {
      mockRepo.findById.mockResolvedValue(mockEntry);
      mockService.updateEntry.mockResolvedValue(null);

      const res = await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'updated' });

      expect(res.status).toBe(404);
    });

    it('returns 401 without auth', async () => {
      const res = await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .send({ answer: 'updated' });
      expect(res.status).toBe(401);
    });

    it('does not call updateEntry when entry not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'updated' });

      expect(mockService.updateEntry).not.toHaveBeenCalled();
    });

    it('handles service error gracefully', async () => {
      mockRepo.findById.mockResolvedValue(mockEntry);
      mockService.updateEntry.mockRejectedValue(new Error('update failed'));

      const res = await request(app)
        .put('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER)
        .send({ answer: 'updated' });

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('DELETE /api/tenants/:id/knowledge-base/:kbId', () => {
    it('returns 404 when entry not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('returns 404 when entry belongs to different tenant', async () => {
      mockRepo.findById.mockResolvedValue({ ...mockEntry, tenant_id: 'other' });

      const res = await request(app)
        .delete('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('returns 204 on success', async () => {
      mockRepo.findById.mockResolvedValue(mockEntry);
      mockService.deleteEntry.mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(204);
    });

    it('returns 401 without auth', async () => {
      const res = await request(app).delete('/api/tenants/t-1/knowledge-base/kb-1');
      expect(res.status).toBe(401);
    });

    it('does not call deleteEntry when entry not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      await request(app)
        .delete('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.deleteEntry).not.toHaveBeenCalled();
    });

    it('handles service error gracefully', async () => {
      mockRepo.findById.mockResolvedValue(mockEntry);
      mockService.deleteEntry.mockRejectedValue(new Error('delete failed'));

      const res = await request(app)
        .delete('/api/tenants/t-1/knowledge-base/kb-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });
});
