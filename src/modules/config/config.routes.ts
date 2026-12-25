import { Router, Request, Response } from 'express';
import { adminAuth } from '../../middleware/admin-auth';
import { MODEL_MULTIPLIERS, UNKNOWN_MODEL_MULTIPLIER } from '../ai-credits/ai-credits.types';

const router = Router();
router.use(adminAuth);

const DEFAULT_MODEL = 'gpt-4o-mini';

router.get('/models', (_req: Request, res: Response) => {
  const models = Object.entries(MODEL_MULTIPLIERS).map(([id, multiplier]) => ({
    id,
    multiplier,
    is_default: id === DEFAULT_MODEL,
  }));

  // Sort: default first, then by multiplier ascending
  models.sort((a, b) => {
    if (a.is_default) return -1;
    if (b.is_default) return 1;
    return a.multiplier - b.multiplier;
  });

  res.json({
    models,
    default_model: DEFAULT_MODEL,
    unknown_model_multiplier: UNKNOWN_MODEL_MULTIPLIER,
  });
});

export { router as configRoutes };
