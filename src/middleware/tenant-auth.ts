import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { TenantAuthPayload } from '../modules/tenant-user/tenant-user.types';
import { tenantUserRepository } from '../modules/tenant-user/tenant-user.repository';

declare global {
  namespace Express {
    interface Request {
      tenantAuth?: TenantAuthPayload;
    }
  }
}

export async function tenantAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const token = authHeader.slice(7);
  if (!token) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as TenantAuthPayload & { iat?: number };
    if (payload.type !== 'tenant_portal') {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    // Reject tokens without iat claim (defense-in-depth)
    if (payload.iat === undefined) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    // Reject tokens issued before the last password change
    const changedAt = await tenantUserRepository.getPasswordChangedAt(payload.userId);
    if (changedAt && payload.iat <= Math.floor(changedAt.getTime() / 1000)) {
      res.status(401).json({ error: 'Password was changed. Please log in again.' });
      return;
    }

    req.tenantAuth = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
