import { Router, Request, Response, NextFunction } from 'express';
import { escalationService } from './escalation.service';
import { escalationRepository } from './escalation.repository';
import { tenantService } from '../tenant/tenant.service';
import { adminAuth } from '../../middleware/admin-auth';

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

// GET /api/tenants/:id/escalations
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const resolved = req.query.resolved !== undefined
      ? req.query.resolved === 'true'
      : undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    if (isNaN(limit) || isNaN(offset) || limit < 1 || offset < 0) {
      res.status(400).json({ error: 'Invalid pagination parameters' });
      return;
    }

    const escalations = await escalationService.getEscalations(req.params.id as string, { resolved, limit, offset });
    res.json(escalations);
  } catch (err) {
    next(err);
  }
});

// GET /api/tenants/:id/escalations/stats
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await escalationService.getStats(req.params.id as string);
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tenants/:id/escalations/resolved
router.delete('/resolved', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await escalationService.deleteResolved(req.params.id as string);
    res.json({ deleted: count });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tenants/:id/escalations/:eid
router.delete('/:eid', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await escalationRepository.findById(req.params.eid as string);
    if (!existing || existing.tenant_id !== req.params.id as string) {
      res.status(404).json({ error: 'Escalation not found' });
      return;
    }

    await escalationService.deleteEscalation(req.params.eid as string);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tenants/:id/escalations/:eid
router.patch('/:eid', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await escalationRepository.findById(req.params.eid as string);
    if (!existing || existing.tenant_id !== req.params.id as string) {
      res.status(404).json({ error: 'Escalation not found' });
      return;
    }

    const updated = await escalationService.markResolved(
      req.params.eid as string,
      req.body.knowledge_base_entry_id
    );
    if (!updated) {
      res.status(404).json({ error: 'Escalation not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export { router as escalationRoutes };
