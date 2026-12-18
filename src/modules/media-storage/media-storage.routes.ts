import { Router, Request, Response, NextFunction } from 'express';
import { adminAuth } from '../../middleware/admin-auth';
import { mediaStorageRepository } from './media-storage.repository';
import { tenantService } from '../tenant/tenant.service';

const GLOBAL_LIMIT_MB = parseInt(process.env.MEDIA_STORAGE_GLOBAL_LIMIT_MB || '2000', 10);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const router = Router();

router.use(adminAuth);

// GET /api/media-storage/stats — global overview (admin-only)
router.get('/stats', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantUsage = await mediaStorageRepository.getUsagePerTenant();
    const totalUsedBytes = tenantUsage.reduce((sum, t) => sum + t.used_bytes, 0);

    res.json({
      global_limit_mb: GLOBAL_LIMIT_MB,
      total_used_mb: parseFloat((totalUsedBytes / (1024 * 1024)).toFixed(1)),
      tenant_usage: tenantUsage.map(t => ({
        tenant_id: t.tenant_id,
        tenant_slug: t.slug,
        firm_name: t.firm_name,
        used_mb: parseFloat((t.used_bytes / (1024 * 1024)).toFixed(1)),
        quota_mb: t.media_storage_quota_mb,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/media-storage/tenant/:id — per-tenant usage (admin-only, verifies tenant exists)
router.get('/tenant/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.params.id as string;

    if (!UUID_RE.test(tenantId)) {
      res.status(400).json({ error: 'Invalid tenant ID format' });
      return;
    }

    const tenant = await tenantService.getPublicById(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found' });
      return;
    }

    const [usedBytes, attachmentCount] = await Promise.all([
      mediaStorageRepository.getTenantUsageBytes(tenantId),
      mediaStorageRepository.getTenantAttachmentCount(tenantId),
    ]);

    res.json({
      used_mb: parseFloat((usedBytes / (1024 * 1024)).toFixed(1)),
      quota_mb: tenant.media_storage_quota_mb,
      attachment_count: attachmentCount,
    });
  } catch (err) {
    next(err);
  }
});

export const mediaStorageRoutes = router;
