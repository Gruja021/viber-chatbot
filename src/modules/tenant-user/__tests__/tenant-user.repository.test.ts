import { tenantUserRepository } from '../tenant-user.repository';
import { pool } from '../../../config/database';

const mockQuery = pool.query as jest.Mock;

const mockUser = {
  id: 'u-1',
  tenant_id: 't-1',
  email: 'user@test.com',
  password_hash: '$2b$10$hash',
  name: 'Test User',
  is_active: true,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

describe('tenantUserRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('findByEmail', () => {
    it('returns user when found', async () => {
      mockQuery.mockResolvedValue({ rows: [mockUser] });

      const result = await tenantUserRepository.findByEmail('t-1', 'user@test.com');

      expect(result).toEqual(mockUser);
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT * FROM tenant_users WHERE tenant_id = $1 AND email = $2',
        ['t-1', 'user@test.com']
      );
    });

    it('returns null when not found', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await tenantUserRepository.findByEmail('t-1', 'no@test.com');

      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('returns user when found', async () => {
      mockQuery.mockResolvedValue({ rows: [mockUser] });

      const result = await tenantUserRepository.findById('u-1');

      expect(result).toEqual(mockUser);
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT * FROM tenant_users WHERE id = $1',
        ['u-1']
      );
    });

    it('returns null when not found', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await tenantUserRepository.findById('u-999');

      expect(result).toBeNull();
    });
  });

  describe('findByTenantId', () => {
    it('returns all users for tenant', async () => {
      const users = [mockUser, { ...mockUser, id: 'u-2', email: 'other@test.com' }];
      mockQuery.mockResolvedValue({ rows: users });

      const result = await tenantUserRepository.findByTenantId('t-1');

      expect(result).toHaveLength(2);
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT * FROM tenant_users WHERE tenant_id = $1 ORDER BY created_at ASC',
        ['t-1']
      );
    });

    it('returns empty array when no users', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await tenantUserRepository.findByTenantId('t-empty');

      expect(result).toEqual([]);
    });
  });

  describe('create', () => {
    it('inserts and returns new user', async () => {
      mockQuery.mockResolvedValue({ rows: [mockUser] });

      const result = await tenantUserRepository.create('t-1', 'user@test.com', '$2b$10$hash', 'Test User');

      expect(result).toEqual(mockUser);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO tenant_users'),
        ['t-1', 'user@test.com', '$2b$10$hash', 'Test User']
      );
    });
  });

  describe('findByIdAndTenantId', () => {
    it('returns user when found with matching tenant', async () => {
      mockQuery.mockResolvedValue({ rows: [mockUser] });

      const result = await tenantUserRepository.findByIdAndTenantId('u-1', 't-1');

      expect(result).toEqual(mockUser);
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT * FROM tenant_users WHERE id = $1 AND tenant_id = $2',
        ['u-1', 't-1']
      );
    });

    it('returns null when tenant does not match', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await tenantUserRepository.findByIdAndTenantId('u-1', 't-other');

      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('returns true when user deleted', async () => {
      mockQuery.mockResolvedValue({ rowCount: 1 });

      const result = await tenantUserRepository.delete('u-1');

      expect(result).toBe(true);
      expect(mockQuery).toHaveBeenCalledWith(
        'DELETE FROM tenant_users WHERE id = $1',
        ['u-1']
      );
    });

    it('returns false when user not found', async () => {
      mockQuery.mockResolvedValue({ rowCount: 0 });

      const result = await tenantUserRepository.delete('u-999');

      expect(result).toBe(false);
    });

    it('handles null rowCount', async () => {
      mockQuery.mockResolvedValue({ rowCount: null });

      const result = await tenantUserRepository.delete('u-1');

      expect(result).toBe(false);
    });
  });
});
