import jwt from 'jsonwebtoken';
import { tenantAuth } from '../tenant-auth';
import { env } from '../../config/env';
import { tenantUserRepository } from '../../modules/tenant-user/tenant-user.repository';

jest.mock('../../modules/tenant-user/tenant-user.repository');
const mockRepo = tenantUserRepository as jest.Mocked<typeof tenantUserRepository>;

describe('tenantAuth middleware', () => {
  const mockNext = jest.fn();
  let mockReq: any;
  let mockRes: any;

  const validPayload = { userId: 'u-1', tenantId: 't-1', email: 'test@test.com', type: 'tenant_portal' };

  beforeEach(() => {
    jest.clearAllMocks();
    mockReq = { headers: {} };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    // Default: no password change recorded
    mockRepo.getPasswordChangedAt.mockResolvedValue(null);
  });

  it('returns 401 without Authorization header', async () => {
    await tenantAuth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 with invalid token', async () => {
    mockReq.headers.authorization = 'Bearer invalid-token';
    await tenantAuth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('sets tenantAuth on request for valid token', async () => {
    const token = jwt.sign(validPayload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.tenantAuth).toMatchObject(validPayload);
  });

  it('returns 401 for expired token', async () => {
    const token = jwt.sign(validPayload, env.JWT_SECRET, { expiresIn: '-1s' });
    mockReq.headers.authorization = `Bearer ${token}`;

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for token signed with wrong secret', async () => {
    const token = jwt.sign(validPayload, 'wrong-secret', { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for empty Bearer token', async () => {
    mockReq.headers.authorization = 'Bearer ';
    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for malformed Authorization header (no Bearer prefix)', async () => {
    mockReq.headers.authorization = 'NotBearer some-token';
    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for token without type claim', async () => {
    const payload = { userId: 'u-1', tenantId: 't-1', email: 'test@test.com' };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for token with wrong type claim', async () => {
    const payload = { userId: 'u-1', tenantId: 't-1', email: 'test@test.com', type: 'admin' };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 when token was issued before password change', async () => {
    // Token issued at t=1000, password changed at t=2000
    const iat = 1000;
    const token = jwt.sign({ ...validPayload, iat }, env.JWT_SECRET);
    mockReq.headers.authorization = `Bearer ${token}`;
    mockRepo.getPasswordChangedAt.mockResolvedValue(new Date(2000 * 1000));

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Password was changed. Please log in again.' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('allows token issued after password change', async () => {
    // Token issued at t=3000, password changed at t=2000
    const iat = 3000;
    const token = jwt.sign({ ...validPayload, iat }, env.JWT_SECRET);
    mockReq.headers.authorization = `Bearer ${token}`;
    mockRepo.getPasswordChangedAt.mockResolvedValue(new Date(2000 * 1000));

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.tenantAuth).toMatchObject(validPayload);
  });

  it('returns 401 when token iat equals password change time (boundary)', async () => {
    // Token issued at same second as password change — should be rejected
    const iat = 2000;
    const token = jwt.sign({ ...validPayload, iat }, env.JWT_SECRET);
    mockReq.headers.authorization = `Bearer ${token}`;
    mockRepo.getPasswordChangedAt.mockResolvedValue(new Date(2000 * 1000));

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Password was changed. Please log in again.' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('still checks password_changed_at when token has iat (noTimestamp not used)', async () => {
    // Tokens generated by jwt.sign always include iat by default
    const token = jwt.sign(validPayload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;
    // Password changed in the future relative to token
    mockRepo.getPasswordChangedAt.mockResolvedValue(new Date(Date.now() + 60000));

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRepo.getPasswordChangedAt).toHaveBeenCalledWith('u-1');
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 when token has no iat (noTimestamp)', async () => {
    // Tokens without iat are rejected as a defense-in-depth measure
    const token = jwt.sign(validPayload, env.JWT_SECRET, { noTimestamp: true });
    mockReq.headers.authorization = `Bearer ${token}`;

    await tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });
});
