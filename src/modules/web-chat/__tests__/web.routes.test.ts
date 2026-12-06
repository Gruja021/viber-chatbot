import request from 'supertest';
import { app } from '../../../app';
import { tenantService } from '../../tenant/tenant.service';

jest.mock('../../tenant/tenant.service');

const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;

describe('web.routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/web/config/:tenantSlug', () => {
    it('returns firm_name and widget_color for valid tenant', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't1',
        slug: 'test-shop',
        firm_name: 'Test Shop',
        widget_color: '#FF6B35',
        widget_bottom_offset: null,
      } as any);

      const res = await request(app).get('/api/web/config/test-shop');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        firm_name: 'Test Shop',
        widget_color: '#FF6B35',
        widget_bottom_offset: null,
      });
    });

    it('returns null widget_color when not set', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't2',
        slug: 'no-color',
        firm_name: 'No Color Firm',
        widget_color: null,
      } as any);

      const res = await request(app).get('/api/web/config/no-color');

      expect(res.status).toBe(200);
      expect(res.body.widget_color).toBeNull();
    });

    it('returns widget_bottom_offset when set', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't6',
        slug: 'offset-shop',
        firm_name: 'Offset Shop',
        widget_color: '#FF6B35',
        widget_bottom_offset: 70,
      } as any);

      const res = await request(app).get('/api/web/config/offset-shop');

      expect(res.status).toBe(200);
      expect(res.body.widget_bottom_offset).toBe(70);
    });

    it('returns null widget_bottom_offset when not set', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't7',
        slug: 'no-offset',
        firm_name: 'No Offset',
        widget_color: null,
        widget_bottom_offset: null,
      } as any);

      const res = await request(app).get('/api/web/config/no-offset');

      expect(res.status).toBe(200);
      expect(res.body.widget_bottom_offset).toBeNull();
    });

    it('returns 404 for unknown tenant', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);

      const res = await request(app).get('/api/web/config/unknown-tenant');

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Tenant not found');
    });

    it('does not require authentication (public endpoint)', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't3',
        slug: 'public-test',
        firm_name: 'Public Test',
        widget_color: null,
      } as any);

      // No Authorization header
      const res = await request(app).get('/api/web/config/public-test');

      expect(res.status).toBe(200);
    });

    it('only returns firm_name, widget_color and widget_bottom_offset (no sensitive data)', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't4',
        slug: 'secure-tenant',
        firm_name: 'Secure Corp',
        widget_color: '#123456',
        widget_bottom_offset: null,
        viber_auth_token: 'secret-viber-token',
        openai_api_key: 'secret-openai-key',
        chatwoot_api_token: 'secret-chatwoot-token',
        system_prompt: 'secret prompt',
      } as any);

      const res = await request(app).get('/api/web/config/secure-tenant');

      expect(res.status).toBe(200);
      expect(Object.keys(res.body)).toEqual(['firm_name', 'widget_color', 'widget_bottom_offset']);
      expect(res.body.firm_name).toBe('Secure Corp');
    });

    it('handles tenantService.getBySlug throwing error (500)', async () => {
      mockTenantService.getBySlug.mockRejectedValue(new Error('DB connection lost'));

      const res = await request(app).get('/api/web/config/broken-tenant');

      expect(res.status).toBe(500);
    });

    it('handles tenant slug with special characters', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);

      const res = await request(app).get('/api/web/config/slug-with-dashes-123');

      expect(res.status).toBe(404);
      expect(mockTenantService.getBySlug).toHaveBeenCalledWith('slug-with-dashes-123');
    });

    it('does not expose database_credentials in response', async () => {
      mockTenantService.getBySlug.mockResolvedValue({
        id: 't5',
        slug: 'cred-tenant',
        firm_name: 'Cred Corp',
        widget_color: null,
        database_credentials: Buffer.from('encrypted-secrets'),
        database_type: 'postgresql',
      } as any);

      const res = await request(app).get('/api/web/config/cred-tenant');

      expect(res.status).toBe(200);
      expect(res.body.database_credentials).toBeUndefined();
      expect(res.body.database_type).toBeUndefined();
    });
  });
});
