import { Router, Request, Response, NextFunction } from 'express';
import { tenantService } from '../tenant/tenant.service';

const router = Router();

/**
 * GET /api/web/config/:tenantSlug
 * Public endpoint — returns only widget-relevant data (no auth required).
 */
router.get('/config/:tenantSlug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantSlug = req.params.tenantSlug as string;
    if (!tenantSlug) {
      res.status(400).json({ error: 'Missing tenant slug' });
      return;
    }

    const tenant = await tenantService.getBySlug(tenantSlug);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found' });
      return;
    }

    res.json({
      firm_name: tenant.firm_name,
      widget_color: tenant.widget_color,
      widget_bottom_offset: tenant.widget_bottom_offset,
    });
  } catch (err) {
    next(err);
  }
});

export { router as webRoutes };
