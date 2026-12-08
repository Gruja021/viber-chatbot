import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { tenantUserService } from '../tenant-user.service';
import { tenantUserRepository } from '../tenant-user.repository';
import { env } from '../../../config/env';

jest.mock('../tenant-user.repository');
jest.mock('../../../config/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const mockRepo = tenantUserRepository as jest.Mocked<typeof tenantUserRepository>;

const mockUser = {
  id: 'u-1',
  tenant_id: 't-1',
  email: 'user@test.com',
  password_hash: '',
  name: 'Test User',
  is_active: true,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

describe('tenantUserService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createUser', () => {
    it('hashes password and creates user', async () => {
      mockRepo.create.mockResolvedValue(mockUser);

      const result = await tenantUserService.createUser('t-1', 'user@test.com', 'password123', 'Test User');

      expect(mockRepo.create).toHaveBeenCalledWith('t-1', 'user@test.com', expect.any(String), 'Test User');
      expect(result).not.toHaveProperty('password_hash');
      expect(result.email).toBe('user@test.com');
    });

    it('normalizes email and name', async () => {
      mockRepo.create.mockResolvedValue(mockUser);

      await tenantUserService.createUser('t-1', '  User@Test.COM  ', 'password123', '  Test User  ');

      expect(mockRepo.create).toHaveBeenCalledWith('t-1', 'user@test.com', expect.any(String), 'Test User');
    });
  });

  describe('listUsers', () => {
    it('returns users without password_hash', async () => {
      mockRepo.findByTenantId.mockResolvedValue([mockUser]);

      const result = await tenantUserService.listUsers('t-1');

      expect(result).toHaveLength(1);
      expect(result[0]).not.toHaveProperty('password_hash');
    });
  });

  describe('deleteUser', () => {
    it('delegates to repository', async () => {
      mockRepo.delete.mockResolvedValue(true);

      const result = await tenantUserService.deleteUser('u-1');

      expect(result).toBe(true);
      expect(mockRepo.delete).toHaveBeenCalledWith('u-1');
    });
  });

  describe('authenticate', () => {
    it('returns null for non-existent user', async () => {
      mockRepo.findByEmail.mockResolvedValue(null);

      const result = await tenantUserService.authenticate('t-1', 'no@test.com', 'password');

      expect(result).toBeNull();
    });

    it('returns null for inactive user', async () => {
      mockRepo.findByEmail.mockResolvedValue({ ...mockUser, is_active: false });

      const result = await tenantUserService.authenticate('t-1', 'user@test.com', 'password');

      expect(result).toBeNull();
    });

    it('returns null for wrong password', async () => {
      const hash = await bcrypt.hash('correct', 10);
      mockRepo.findByEmail.mockResolvedValue({ ...mockUser, password_hash: hash });

      const result = await tenantUserService.authenticate('t-1', 'user@test.com', 'wrong');

      expect(result).toBeNull();
    });

    it('returns AuthResult with token and user for valid credentials', async () => {
      const hash = await bcrypt.hash('correct', 10);
      mockRepo.findByEmail.mockResolvedValue({ ...mockUser, password_hash: hash });

      const result = await tenantUserService.authenticate('t-1', 'user@test.com', 'correct');

      expect(result).toBeTruthy();
      expect(result!.user).not.toHaveProperty('password_hash');
      expect(result!.user.email).toBe('user@test.com');

      const payload = jwt.verify(result!.token, env.JWT_SECRET) as any;
      expect(payload.userId).toBe('u-1');
      expect(payload.tenantId).toBe('t-1');
      expect(payload.email).toBe('user@test.com');
      expect(payload.type).toBe('tenant_portal');
    });
  });

  describe('getUserById', () => {
    it('returns null when user not found', async () => {
      mockRepo.findById.mockResolvedValue(null);

      const result = await tenantUserService.getUserById('u-999');

      expect(result).toBeNull();
    });

    it('returns public user when found', async () => {
      mockRepo.findById.mockResolvedValue(mockUser);

      const result = await tenantUserService.getUserById('u-1');

      expect(result).not.toBeNull();
      expect(result).not.toHaveProperty('password_hash');
      expect(result!.email).toBe('user@test.com');
    });
  });
});
