import request from 'supertest';
import { app } from '../../../app';
import { tenantService } from '../../tenant/tenant.service';
import { tenantUserService } from '../tenant-user.service';
import { tenantUserRepository } from '../tenant-user.repository';

jest.mock('../../tenant/tenant.service');
jest.mock('../tenant-user.service');
jest.mock('../tenant-user.repository');

const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;
const mockUserService = tenantUserService as jest.Mocked<typeof tenantUserService>;
const mockUserRepo = tenantUserRepository as jest.Mocked<typeof tenantUserRepository>;

const AUTH_HEADER = 'Bearer test-admin-token';

const mockPublicUser = {
  id: 'u-1',
  tenant_id: 't-1',
  email: 'user@test.com',
  name: 'Test User',
  is_active: true,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

describe('tenant user admin routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/tenants/:id/users', () => {
    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/tenants/t-1/users');
      expect(res.status).toBe(401);
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER);
      expect(res.status).toBe(404);
    });

    it('returns users list', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1' } as any);
      mockUserService.listUsers.mockResolvedValue([mockPublicUser]);

      const res = await request(app)
        .get('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].email).toBe('user@test.com');
    });
  });

  describe('POST /api/tenants/:id/users', () => {
    it('returns 400 without required fields', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER)
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 400 for invalid email', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER)
        .send({ email: 'not-email', password: 'password123', name: 'User' });

      expect(res.status).toBe(400);
    });

    it('returns 400 for short password', async () => {
      const res = await request(app)
        .post('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER)
        .send({ email: 'user@test.com', password: 'short', name: 'User' });

      expect(res.status).toBe(400);
    });

    it('creates user successfully', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1' } as any);
      mockUserService.createUser.mockResolvedValue(mockPublicUser);

      const res = await request(app)
        .post('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER)
        .send({ email: 'user@test.com', password: 'password123', name: 'Test User' });

      expect(res.status).toBe(201);
      expect(res.body.email).toBe('user@test.com');
    });

    it('returns 409 for duplicate email', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1' } as any);
      mockUserService.createUser.mockRejectedValue({ code: '23505' });

      const res = await request(app)
        .post('/api/tenants/t-1/users')
        .set('Authorization', AUTH_HEADER)
        .send({ email: 'user@test.com', password: 'password123', name: 'Test User' });

      expect(res.status).toBe(409);
    });
  });

  describe('DELETE /api/tenants/:id/users/:userId', () => {
    it('returns 404 when tenant not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/users/u-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('returns 404 when user not found', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1' } as any);
      mockUserRepo.findByIdAndTenantId.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/users/u-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
    });

    it('returns 404 when user belongs to different tenant', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1' } as any);
      mockUserRepo.findByIdAndTenantId.mockResolvedValue(null);

      const res = await request(app)
        .delete('/api/tenants/t-1/users/u-other')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(404);
      expect(mockUserRepo.findByIdAndTenantId).toHaveBeenCalledWith('u-other', 't-1');
    });

    it('deletes user successfully', async () => {
      mockTenantService.getPublicById.mockResolvedValue({ id: 't-1' } as any);
      mockUserRepo.findByIdAndTenantId.mockResolvedValue({ id: 'u-1', tenant_id: 't-1' } as any);
      mockUserService.deleteUser.mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/tenants/t-1/users/u-1')
        .set('Authorization', AUTH_HEADER);

      expect(res.status).toBe(204);
    });
  });
});
