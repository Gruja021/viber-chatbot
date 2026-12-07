import request from 'supertest';
import { app } from '../../../app';
import { analyticsService } from '../analytics.service';
import { tenantService } from '../../tenant/tenant.service';

jest.mock('../analytics.service');
jest.mock('../../tenant/tenant.service');

const mockService = analyticsService as jest.Mocked<typeof analyticsService>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;

const AUTH_HEADER = 'Bearer test-admin-token';

const mockDashboard = {
  period: '30d' as const,
  summary: {
    total_conversations: 100,
    ai_resolved: 80,
    escalated: 20,
    ai_resolution_rate: 80,
    avg_ai_messages_per_conversation: 3.5,
    total_credits_used: 500,
  },
  daily_volumes: [],
  platform_breakdown: [],
  escalation_breakdown: [],
  top_escalation_reasons: [],
};

describe('analytics.routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTenantService.getPublicById.mockResolvedValue({ id: 't-1', slug: 'test' } as any);
  });

  describe('GET /api/tenants/:id/analytics', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/tenants/t-1/analytics');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tenants/t-1/analytics')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('returns 200 with dashboard data', async () => {
      mockService.getDashboard.mockResolvedValue(mockDashboard);

      const res = await request(app)
        .get('/api/tenants/t-1/analytics')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.period).toBe('30d');
      expect(res.body.summary.total_conversations).toBe(100);
    });

    it('passes period=7d parameter', async () => {
      mockService.getDashboard.mockResolvedValue({ ...mockDashboard, period: '7d' });

      await request(app)
        .get('/api/tenants/t-1/analytics?period=7d')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getDashboard).toHaveBeenCalledWith('t-1', '7d');
    });

    it('passes period=90d parameter', async () => {
      mockService.getDashboard.mockResolvedValue({ ...mockDashboard, period: '90d' });

      await request(app)
        .get('/api/tenants/t-1/analytics?period=90d')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getDashboard).toHaveBeenCalledWith('t-1', '90d');
    });

    it('defaults to 30d for invalid period', async () => {
      mockService.getDashboard.mockResolvedValue(mockDashboard);

      await request(app)
        .get('/api/tenants/t-1/analytics?period=invalid')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getDashboard).toHaveBeenCalledWith('t-1', '30d');
    });

    it('defaults to 30d when period is empty', async () => {
      mockService.getDashboard.mockResolvedValue(mockDashboard);

      await request(app)
        .get('/api/tenants/t-1/analytics?period=')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getDashboard).toHaveBeenCalledWith('t-1', '30d');
    });

    it('defaults to 30d when period not provided', async () => {
      mockService.getDashboard.mockResolvedValue(mockDashboard);

      await request(app)
        .get('/api/tenants/t-1/analytics')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getDashboard).toHaveBeenCalledWith('t-1', '30d');
    });

    it('handles service error gracefully', async () => {
      mockService.getDashboard.mockRejectedValue(new Error('DB down'));

      const res = await request(app)
        .get('/api/tenants/t-1/analytics')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });

    it('returns full dashboard structure', async () => {
      const fullDashboard = {
        ...mockDashboard,
        daily_volumes: [{ date: '2024-01-01', conversations: 5, messages: 20, escalations: 1 }],
        platform_breakdown: [{ platform: 'viber', count: 60, percentage: 100 }],
        escalation_breakdown: [{ escalation_type: 'ai_escalation', count: 10 }],
        top_escalation_reasons: [{ reason: 'Cannot answer', count: 5 }],
      };
      mockService.getDashboard.mockResolvedValue(fullDashboard);

      const res = await request(app)
        .get('/api/tenants/t-1/analytics')
        .set('Authorization', AUTH_HEADER);

      expect(res.body.daily_volumes).toHaveLength(1);
      expect(res.body.platform_breakdown).toHaveLength(1);
      expect(res.body.escalation_breakdown).toHaveLength(1);
      expect(res.body.top_escalation_reasons).toHaveLength(1);
    });
  });

  describe('GET /api/tenants/:id/analytics/summary', () => {
    it('returns 200 with summary', async () => {
      mockService.getSummary.mockResolvedValue(mockDashboard.summary);

      const res = await request(app)
        .get('/api/tenants/t-1/analytics/summary')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.total_conversations).toBe(100);
      expect(res.body.ai_resolution_rate).toBe(80);
    });

    it('passes period parameter', async () => {
      mockService.getSummary.mockResolvedValue(mockDashboard.summary);

      await request(app)
        .get('/api/tenants/t-1/analytics/summary?period=90d')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getSummary).toHaveBeenCalledWith('t-1', '90d');
    });

    it('defaults to 30d for invalid period', async () => {
      mockService.getSummary.mockResolvedValue(mockDashboard.summary);

      await request(app)
        .get('/api/tenants/t-1/analytics/summary?period=bad')
        .set('Authorization', AUTH_HEADER);

      expect(mockService.getSummary).toHaveBeenCalledWith('t-1', '30d');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/tenants/t-1/analytics/summary');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tenants/t-1/analytics/summary')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('handles service error gracefully', async () => {
      mockService.getSummary.mockRejectedValue(new Error('failed'));

      const res = await request(app)
        .get('/api/tenants/t-1/analytics/summary')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });

    it('returns all summary fields', async () => {
      mockService.getSummary.mockResolvedValue(mockDashboard.summary);

      const res = await request(app)
        .get('/api/tenants/t-1/analytics/summary')
        .set('Authorization', AUTH_HEADER);

      expect(res.body).toEqual(expect.objectContaining({
        total_conversations: 100,
        ai_resolved: 80,
        escalated: 20,
        ai_resolution_rate: 80,
        avg_ai_messages_per_conversation: 3.5,
        total_credits_used: 500,
      }));
    });
  });
});
