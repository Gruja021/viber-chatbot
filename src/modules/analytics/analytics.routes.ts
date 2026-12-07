import { Router, Request, Response, NextFunction } from 'express';
import { analyticsService } from './analytics.service';
import { tenantService } from '../tenant/tenant.service';
import { adminAuth } from '../../middleware/admin-auth';
import { AnalyticsPeriod } from './analytics.types';

const router = Router({ mergeParams: true });

router.use(adminAuth);

// Verify tenant exists middleware
async function verifyTenant(req: Request, res: Response, next: NextFunction) {
  const tenant = await tenantService.getPublicById(req.params.id as string);
  if (!tenant) {
    res.status(404).json({ error: 'Tenant not found' });
    return;
  }
  next();
}

router.use(verifyTenant);

const VALID_PERIODS = ['7d', '30d', '90d'];

function parsePeriod(value: unknown): AnalyticsPeriod {
  if (typeof value === 'string' && VALID_PERIODS.includes(value)) {
    return value as AnalyticsPeriod;
  }
  return '30d';
}

// GET /api/tenants/:id/analytics
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const dashboard = await analyticsService.getDashboard(req.params.id as string, period);
    res.json(dashboard);
  } catch (err) {
    next(err);
  }
});

// GET /api/tenants/:id/analytics/summary
router.get('/summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const summary = await analyticsService.getSummary(req.params.id as string, period);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

export { router as analyticsRoutes };
