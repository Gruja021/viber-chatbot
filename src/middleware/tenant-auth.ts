import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { TenantAuthPayload } from '../modules/tenant-user/tenant-user.types';

declare global {
  namespace Express {
    interface Request {
      tenantAuth?: TenantAuthPayload;
    }
  }
}

export function tenantAuth(req: Request, res: Response, next: NextFunction): void {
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
    const payload = jwt.verify(token, env.JWT_SECRET) as TenantAuthPayload;
    if (payload.type !== 'tenant_portal') {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    req.tenantAuth = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
