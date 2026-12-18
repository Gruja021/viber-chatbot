import request from 'supertest';
import { app } from '../../../app';
import { mediaStorageRepository } from '../media-storage.repository';
import { tenantService } from '../../tenant/tenant.service';

jest.mock('../media-storage.repository');
jest.mock('../../tenant/tenant.service');

const mockRepo = mediaStorageRepository as jest.Mocked<typeof mediaStorageRepository>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;

const AUTH_HEADER = 'Bearer test-admin-token';

describe('media-storage.routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/media-storage/stats', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/media-storage/stats');
      expect(res.status).toBe(401);
    });

    it('returns global stats with tenant usage', async () => {
      mockRepo.getUsagePerTenant.mockResolvedValue([
        {
          tenant_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          slug: 'firma-a',
          firm_name: 'Firma A',
          media_storage_quota_mb: 500,
          used_bytes: 245 * 1024 * 1024,
        },
        {
          tenant_id: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
          slug: 'firma-b',
          firm_name: 'Firma B',
          media_storage_quota_mb: null,
          used_bytes: 10 * 1024 * 1024,
        },
      ]);

      const res = await request(app)
        .get('/api/media-storage/stats')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.global_limit_mb).toBe(2000);
      expect(res.body.total_used_mb).toBe(255);
      expect(res.body.tenant_usage).toHaveLength(2);
      expect(res.body.tenant_usage[0]).toEqual({
        tenant_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        tenant_slug: 'firma-a',
        firm_name: 'Firma A',
        used_mb: 245,
        quota_mb: 500,
      });
      expect(res.body.tenant_usage[1].quota_mb).toBeNull();
    });

    it('returns empty tenant_usage when no tenants', async () => {
      mockRepo.getUsagePerTenant.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/media-storage/stats')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.total_used_mb).toBe(0);
      expect(res.body.tenant_usage).toEqual([]);
    });

    it('handles service error', async () => {
      mockRepo.getUsagePerTenant.mockRejectedValue(new Error('DB down'));

      const res = await request(app)
        .get('/api/media-storage/stats')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });

  describe('GET /api/media-storage/tenant/:id', () => {
    const VALID_ID = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';

    it('returns 401 without auth', async () => {
      const res = await request(app).get(`/api/media-storage/tenant/${VALID_ID}`);
      expect(res.status).toBe(401);
    });

    it('returns 400 for invalid tenant ID format', async () => {
      const res = await request(app)
        .get('/api/media-storage/tenant/not-a-uuid')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid tenant ID');
    });

    it('returns 400 for numeric tenant ID', async () => {
      const res = await request(app)
        .get('/api/media-storage/tenant/12345')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(400);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get(`/api/media-storage/tenant/${VALID_ID}`)
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Tenant not found');
    });

    it('returns per-tenant usage', async () => {
      mockTenantService.getPublicById.mockResolvedValue({
        id: VALID_ID,
        media_storage_quota_mb: 100,
      } as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(23.4 * 1024 * 1024);
      mockRepo.getTenantAttachmentCount.mockResolvedValue(156);

      const res = await request(app)
        .get(`/api/media-storage/tenant/${VALID_ID}`)
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.used_mb).toBe(23.4);
      expect(res.body.quota_mb).toBe(100);
      expect(res.body.attachment_count).toBe(156);
    });

    it('returns null quota_mb when tenant has no quota', async () => {
      mockTenantService.getPublicById.mockResolvedValue({
        id: VALID_ID,
        media_storage_quota_mb: null,
      } as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(5 * 1024 * 1024);
      mockRepo.getTenantAttachmentCount.mockResolvedValue(10);

      const res = await request(app)
        .get(`/api/media-storage/tenant/${VALID_ID}`)
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.quota_mb).toBeNull();
    });

    it('handles service error', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: VALID_ID } as any);
      mockRepo.getTenantUsageBytes.mockRejectedValue(new Error('DB down'));

      const res = await request(app)
        .get(`/api/media-storage/tenant/${VALID_ID}`)
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBeGreaterThanOrEqual(500);
    });
  });
});
