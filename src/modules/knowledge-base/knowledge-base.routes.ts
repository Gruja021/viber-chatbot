import { Router, Request, Response, NextFunction } from 'express';
import { knowledgeBaseService } from './knowledge-base.service';
import { knowledgeBaseRepository } from './knowledge-base.repository';
import { tenantService } from '../tenant/tenant.service';
import { adminAuth } from '../../middleware/admin-auth';

const MAX_FIELD_LENGTH = 5000;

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

// GET /api/tenants/:id/knowledge-base
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = req.query.search as string | undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    if (isNaN(limit) || isNaN(offset) || limit < 1 || offset < 0) {
      res.status(400).json({ error: 'Invalid pagination parameters' });
      return;
    }

    const entries = await knowledgeBaseService.getEntries(req.params.id as string, { search, limit, offset });
    res.json(entries);
  } catch (err) {
    next(err);
  }
});

// POST /api/tenants/:id/knowledge-base
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { question, answer } = req.body;
    if (!question || !answer) {
      res.status(400).json({ error: 'question and answer are required' });
      return;
    }
    if (question.length > MAX_FIELD_LENGTH || answer.length > MAX_FIELD_LENGTH) {
      res.status(400).json({ error: `question and answer must be at most ${MAX_FIELD_LENGTH} characters` });
      return;
    }

    const entry = await knowledgeBaseService.createEntry(req.params.id as string, req.body);
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

// POST /api/tenants/:id/knowledge-base/from-escalation
router.post('/from-escalation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { escalation_id, question, answer } = req.body;
    if (!escalation_id || !question || !answer) {
      res.status(400).json({ error: 'escalation_id, question, and answer are required' });
      return;
    }
    if (question.length > MAX_FIELD_LENGTH || answer.length > MAX_FIELD_LENGTH) {
      res.status(400).json({ error: `question and answer must be at most ${MAX_FIELD_LENGTH} characters` });
      return;
    }

    const entry = await knowledgeBaseService.createFromEscalation(req.params.id as string, escalation_id, req.body);
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

// PUT /api/tenants/:id/knowledge-base/:kbId
router.put('/:kbId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await knowledgeBaseRepository.findById(req.params.kbId as string);
    if (!existing || existing.tenant_id !== req.params.id as string) {
      res.status(404).json({ error: 'Knowledge base entry not found' });
      return;
    }

    const { question, answer } = req.body;
    if ((question !== undefined && question.length > MAX_FIELD_LENGTH) ||
        (answer !== undefined && answer.length > MAX_FIELD_LENGTH)) {
      res.status(400).json({ error: `question and answer must be at most ${MAX_FIELD_LENGTH} characters` });
      return;
    }

    const updated = await knowledgeBaseService.updateEntry(req.params.kbId as string, req.body);
    if (!updated) {
      res.status(404).json({ error: 'Knowledge base entry not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tenants/:id/knowledge-base/:kbId
router.delete('/:kbId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await knowledgeBaseRepository.findById(req.params.kbId as string);
    if (!existing || existing.tenant_id !== req.params.id as string) {
      res.status(404).json({ error: 'Knowledge base entry not found' });
      return;
    }

    await knowledgeBaseService.deleteEntry(req.params.kbId as string);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export { router as knowledgeBaseRoutes };
