import jwt from 'jsonwebtoken';
import { tenantAuth } from '../tenant-auth';
import { env } from '../../config/env';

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
  });

  it('returns 401 without Authorization header', () => {
    tenantAuth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 with invalid token', () => {
    mockReq.headers.authorization = 'Bearer invalid-token';
    tenantAuth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('sets tenantAuth on request for valid token', () => {
    const token = jwt.sign(validPayload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.tenantAuth).toMatchObject(validPayload);
  });

  it('returns 401 for expired token', () => {
    const token = jwt.sign(validPayload, env.JWT_SECRET, { expiresIn: '-1s' });
    mockReq.headers.authorization = `Bearer ${token}`;

    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for token signed with wrong secret', () => {
    const token = jwt.sign(validPayload, 'wrong-secret', { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for empty Bearer token', () => {
    mockReq.headers.authorization = 'Bearer ';
    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for malformed Authorization header (no Bearer prefix)', () => {
    mockReq.headers.authorization = 'NotBearer some-token';
    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for token without type claim', () => {
    const payload = { userId: 'u-1', tenantId: 't-1', email: 'test@test.com' };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('returns 401 for token with wrong type claim', () => {
    const payload = { userId: 'u-1', tenantId: 't-1', email: 'test@test.com', type: 'admin' };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '1h' });
    mockReq.headers.authorization = `Bearer ${token}`;

    tenantAuth(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
    expect(mockNext).not.toHaveBeenCalled();
  });
});
