import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { tenantUserService } from '../tenant-user.service';
import { tenantUserRepository } from '../tenant-user.repository';
import { emailService } from '../../email/email.service';
import { env } from '../../../config/env';

jest.mock('../tenant-user.repository');
jest.mock('../../email/email.service');
jest.mock('../../../config/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const mockEmailService = emailService as jest.Mocked<typeof emailService>;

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

const envModule = require('../../../config/env');

describe('tenantUserService', () => {
  let originalEnv: Record<string, unknown>;

  beforeEach(() => {
    jest.clearAllMocks();
    originalEnv = { ...envModule.env };
  });

  afterEach(() => {
    Object.assign(envModule.env, originalEnv);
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

    it('normalizes email before lookup', async () => {
      mockRepo.findByEmail.mockResolvedValue(null);

      await tenantUserService.authenticate('t-1', '  User@TEST.com  ', 'password');

      expect(mockRepo.findByEmail).toHaveBeenCalledWith('t-1', 'user@test.com');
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

  describe('requestPasswordReset', () => {
    beforeEach(() => {
      mockRepo.hasRecentResetToken.mockResolvedValue(false);
    });

    it('saves token hash and sends email when user exists', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');

      expect(mockRepo.saveResetToken).toHaveBeenCalledWith(
        't-1', 'user@test.com', expect.any(String), expect.any(Date)
      );
      expect(mockEmailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        'user@test.com', expect.stringContaining('reset-password?token='), 'Test Firm'
      );
    });

    it('does not send email when user does not exist', async () => {
      mockRepo.saveResetToken.mockResolvedValue(false);

      await tenantUserService.requestPasswordReset('t-1', 'no@test.com', 'Test Firm');

      expect(mockEmailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('normalizes email', async () => {
      mockRepo.saveResetToken.mockResolvedValue(false);

      await tenantUserService.requestPasswordReset('t-1', '  User@TEST.com  ', 'Test Firm');

      expect(mockRepo.saveResetToken).toHaveBeenCalledWith(
        't-1', 'user@test.com', expect.any(String), expect.any(Date)
      );
    });

    it('sets token expiry to approximately 1 hour from now', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      const before = Date.now();
      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');
      const after = Date.now();

      const expiresAt = mockRepo.saveResetToken.mock.calls[0][3] as Date;
      const expiryMs = expiresAt.getTime();
      // Should be ~1 hour (3600000ms) from now, with small tolerance
      expect(expiryMs).toBeGreaterThanOrEqual(before + 3600000 - 100);
      expect(expiryMs).toBeLessThanOrEqual(after + 3600000 + 100);
    });

    it('stores SHA-256 hash of raw token in DB, not the raw token', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');

      const storedHash = mockRepo.saveResetToken.mock.calls[0][2] as string;
      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      const rawToken = new URL(emailUrl, 'http://x').searchParams.get('token')!;

      // Stored hash should be SHA-256 of raw token
      const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      expect(storedHash).toBe(expectedHash);
      // Raw token should NOT equal stored hash
      expect(rawToken).not.toBe(storedHash);
    });

    it('uses CORS_ORIGIN as fallback when APP_URL is empty', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      envModule.env.APP_URL = '';
      envModule.env.CORS_ORIGIN = 'https://portal.example.com';

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');

      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      expect(emailUrl).toMatch(/^https:\/\/portal\.example\.com\/reset-password\?token=/);
    });

    it('uses APP_URL when available', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      envModule.env.APP_URL = 'https://app.tellvivo.com';

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');

      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      expect(emailUrl).toMatch(/^https:\/\/app\.tellvivo\.com\/reset-password\?token=/);
    });

    it('rolls back token when email fails to send', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockRepo.clearResetToken.mockResolvedValue(undefined);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(false);

      await expect(tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm'))
        .resolves.toBeUndefined();
      expect(mockRepo.saveResetToken).toHaveBeenCalled();
      expect(mockRepo.clearResetToken).toHaveBeenCalledWith('t-1', 'user@test.com');
    });

    it('propagates error when clearResetToken throws during rollback', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(false);
      mockRepo.clearResetToken.mockRejectedValue(new Error('DB connection lost'));

      await expect(tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm'))
        .rejects.toThrow('DB connection lost');
    });

    it('skips token generation when cooldown is active', async () => {
      mockRepo.hasRecentResetToken.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');

      expect(mockRepo.saveResetToken).not.toHaveBeenCalled();
      expect(mockEmailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('includes slug param in reset URL when tenantSlug is provided', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm', 'acme-corp');

      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      expect(emailUrl).toContain('&slug=acme-corp');
    });

    it('omits slug param when tenantSlug is not provided', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Test Firm');

      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      expect(emailUrl).not.toContain('&slug=');
    });

    it('propagates error when sendPasswordResetEmail throws', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockRejectedValue(new Error('SMTP down'));

      await expect(tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm'))
        .rejects.toThrow('SMTP down');
    });

    it('encodes special characters in slug param', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm', 'firma sa razmacima');

      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      expect(emailUrl).toContain('slug=firma%20sa%20razmacima');
    });

    it('passes cooldown threshold as Date to hasRecentResetToken', async () => {
      mockRepo.hasRecentResetToken.mockResolvedValue(false);
      mockRepo.saveResetToken.mockResolvedValue(false);

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm');

      expect(mockRepo.hasRecentResetToken).toHaveBeenCalledWith('t-1', 'user@test.com', expect.any(Date));
    });

    it('checks cooldown with normalized email', async () => {
      mockRepo.hasRecentResetToken.mockResolvedValue(true);

      await tenantUserService.requestPasswordReset('t-1', '  User@TEST.com  ', 'Firm');

      expect(mockRepo.hasRecentResetToken).toHaveBeenCalledWith('t-1', 'user@test.com', expect.any(Date));
    });

    it('constructs reset URL with empty baseUrl when both APP_URL and CORS_ORIGIN are empty', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      envModule.env.APP_URL = '';
      envModule.env.CORS_ORIGIN = '';

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm');

      const emailUrl = mockEmailService.sendPasswordResetEmail.mock.calls[0][1] as string;
      expect(emailUrl).toMatch(/^\/reset-password\?token=/);
    });

    it('blocks email and rolls back token when APP_URL is localhost in production', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockRepo.clearResetToken.mockResolvedValue(undefined);

      envModule.env.NODE_ENV = 'production';
      envModule.env.APP_URL = '';
      envModule.env.CORS_ORIGIN = 'http://localhost:4200';

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm');

      expect(mockEmailService.sendPasswordResetEmail).not.toHaveBeenCalled();
      expect(mockRepo.clearResetToken).toHaveBeenCalledWith('t-1', 'user@test.com');
    });

    it('sends email normally when APP_URL is localhost in development', async () => {
      mockRepo.saveResetToken.mockResolvedValue(true);
      mockEmailService.sendPasswordResetEmail.mockResolvedValue(true);

      envModule.env.NODE_ENV = 'development';
      envModule.env.APP_URL = '';
      envModule.env.CORS_ORIGIN = 'http://localhost:4200';

      await tenantUserService.requestPasswordReset('t-1', 'user@test.com', 'Firm');

      expect(mockEmailService.sendPasswordResetEmail).toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('throws when password is too short', async () => {
      await expect(tenantUserService.resetPassword('a'.repeat(64), 'short'))
        .rejects.toThrow('Password must be between');
    });

    it('throws when password is too long', async () => {
      await expect(tenantUserService.resetPassword('a'.repeat(64), 'x'.repeat(129)))
        .rejects.toThrow('Password must be between');
    });

    it('accepts password of exactly 128 characters', async () => {
      mockRepo.consumeResetToken.mockResolvedValue('u-1');

      const result = await tenantUserService.resetPassword('a'.repeat(64), 'x'.repeat(128));
      expect(result).toBe(true);
    });

    it('accepts password of exactly 8 characters (minimum boundary)', async () => {
      mockRepo.consumeResetToken.mockResolvedValue('u-1');

      const result = await tenantUserService.resetPassword('a'.repeat(64), '12345678');
      expect(result).toBe(true);
    });

    it('returns false when same token is used twice (replay prevention)', async () => {
      const rawToken = crypto.randomBytes(32).toString('hex');
      mockRepo.consumeResetToken
        .mockResolvedValueOnce('u-1')
        .mockResolvedValueOnce(null);

      expect(await tenantUserService.resetPassword(rawToken, 'newpassword1')).toBe(true);
      expect(await tenantUserService.resetPassword(rawToken, 'newpassword2')).toBe(false);
    });

    it('returns false for invalid token', async () => {
      mockRepo.consumeResetToken.mockResolvedValue(null);

      const result = await tenantUserService.resetPassword('invalid-token', 'newpassword');

      expect(result).toBe(false);
    });

    it('returns true and calls consumeResetToken atomically for valid token', async () => {
      mockRepo.consumeResetToken.mockResolvedValue('u-1');

      const rawToken = crypto.randomBytes(32).toString('hex');
      const result = await tenantUserService.resetPassword(rawToken, 'newpassword');

      expect(result).toBe(true);
      const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      expect(mockRepo.consumeResetToken).toHaveBeenCalledWith(expectedHash, expect.any(String));
    });

    it('stores bcrypt hash, not plaintext password', async () => {
      mockRepo.consumeResetToken.mockResolvedValue('u-1');

      await tenantUserService.resetPassword(crypto.randomBytes(32).toString('hex'), 'myNewPassword');

      const storedPasswordHash = mockRepo.consumeResetToken.mock.calls[0][1] as string;
      expect(storedPasswordHash).not.toBe('myNewPassword');
      expect(storedPasswordHash).toMatch(/^\$2[aby]?\$/); // bcrypt pattern
      // Verify it matches
      const matches = await bcrypt.compare('myNewPassword', storedPasswordHash);
      expect(matches).toBe(true);
    });

    it('propagates error when consumeResetToken throws', async () => {
      mockRepo.consumeResetToken.mockRejectedValue(new Error('DB error'));

      await expect(tenantUserService.resetPassword('a'.repeat(64), 'newpassword'))
        .rejects.toThrow('DB error');
    });
  });
});
