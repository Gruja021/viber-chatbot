import { Router, Request, Response, NextFunction } from 'express';
import { tenantUserService } from '../tenant-user/tenant-user.service';
import { tenantService } from '../tenant/tenant.service';
import { escalationService } from '../escalation/escalation.service';
import { escalationRepository } from '../escalation/escalation.repository';
import { knowledgeBaseService } from '../knowledge-base/knowledge-base.service';
import { knowledgeBaseRepository } from '../knowledge-base/knowledge-base.repository';
import { analyticsService } from '../analytics/analytics.service';
import { tenantAuth } from '../../middleware/tenant-auth';
import { loginRateLimiter, forgotPasswordRateLimiter, resetPasswordRateLimiter, changePasswordRateLimiter } from '../../middleware/rate-limiter';
import { EscalationType } from '../escalation/escalation.types';
import { AnalyticsPeriod } from '../analytics/analytics.types';

const VALID_ESCALATION_TYPES: EscalationType[] = ['ai_escalation', 'credit_limit', 'handover_keyword', 'off_hours'];
const MAX_KB_FIELD_LENGTH = 5000;

const router = Router();

// --- Public: Login ---
router.post('/login', loginRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slug, email, password } = req.body;
    if (!slug || !email || !password
        || typeof slug !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'slug, email, and password are required' });
      return;
    }

    if (password.length > 128) {
      res.status(400).json({ error: 'Password too long' });
      return;
    }

    const tenant = await tenantService.getBySlug(slug);
    if (!tenant) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const result = await tenantUserService.authenticate(tenant.id, email, password);
    if (!result) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    res.json({
      token: result.token,
      tenant_id: tenant.id,
      tenant_slug: tenant.slug,
      firm_name: tenant.firm_name,
      user_id: result.user.id,
      email: result.user.email,
      name: result.user.name,
    });
  } catch (err) {
    next(err);
  }
});

// --- Public: Forgot Password ---
router.post('/forgot-password', forgotPasswordRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slug, email } = req.body;
    if (!slug || !email || typeof slug !== 'string' || typeof email !== 'string') {
      res.status(400).json({ error: 'slug and email are required' });
      return;
    }

    const tenant = await tenantService.getBySlug(slug);
    if (tenant) {
      await tenantUserService.requestPasswordReset(tenant.id, email, tenant.firm_name, tenant.slug);
    }

    // Always return 200 to prevent email enumeration
    res.json({ message: 'If an account exists with this email, a reset link has been sent.' });
  } catch (err) {
    next(err);
  }
});

// --- Public: Reset Password ---
router.post('/reset-password', resetPasswordRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token, password } = req.body;
    if (!token || !password || typeof token !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'token and password are required' });
      return;
    }

    if (!/^[a-f0-9]{64}$/.test(token)) {
      res.status(400).json({ error: 'Invalid reset token format' });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }

    if (password.length > 128) {
      res.status(400).json({ error: 'Password too long' });
      return;
    }

    const success = await tenantUserService.resetPassword(token, password);
    if (!success) {
      res.status(400).json({ error: 'Invalid or expired reset token' });
      return;
    }

    res.json({ message: 'Password has been reset successfully' });
  } catch (err) {
    next(err);
  }
});

// --- Protected routes ---
router.use(tenantAuth);

// POST /api/portal/change-password
router.post('/change-password', changePasswordRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password
        || typeof current_password !== 'string' || typeof new_password !== 'string') {
      res.status(400).json({ error: 'current_password and new_password are required' });
      return;
    }

    if (current_password.length > 128) {
      res.status(400).json({ error: 'Password too long' });
      return;
    }

    if (new_password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }

    if (new_password.length > 128) {
      res.status(400).json({ error: 'Password too long' });
      return;
    }

    await tenantUserService.changePassword(req.tenantAuth!.userId, current_password, new_password);
    res.json({ message: 'Password changed successfully' });
  } catch (err: any) {
    if (err.message === 'Invalid current password') {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }
    if (err.message === 'User not found') {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    next(err);
  }
});

// GET /api/portal/me
router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await tenantUserService.getUserById(req.tenantAuth!.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const tenant = await tenantService.getPublicById(req.tenantAuth!.tenantId);
    res.json({
      user,
      tenant: tenant ? { id: tenant.id, slug: tenant.slug, firm_name: tenant.firm_name } : null,
    });
  } catch (err) {
    next(err);
  }
});

// --- Escalations ---
router.get('/escalations', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.tenantAuth!.tenantId;
    const resolved = req.query.resolved !== undefined
      ? req.query.resolved === 'true'
      : undefined;
    const limit = Math.min(req.query.limit ? parseInt(req.query.limit as string, 10) : 50, 200);
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    if (isNaN(limit) || isNaN(offset) || limit < 1 || offset < 0) {
      res.status(400).json({ error: 'Invalid pagination parameters' });
      return;
    }

    let types: EscalationType[] | undefined;
    if (req.query.types) {
      const raw = (req.query.types as string).split(',').map(t => t.trim()).filter(Boolean);
      const invalid = raw.filter(t => !VALID_ESCALATION_TYPES.includes(t as EscalationType));
      if (invalid.length > 0) {
        res.status(400).json({ error: `Invalid escalation type(s): ${invalid.join(', ')}` });
        return;
      }
      types = raw as EscalationType[];
    }

    const escalations = await escalationService.getEscalations(tenantId, { resolved, limit, offset, types });
    res.json(escalations);
  } catch (err) {
    next(err);
  }
});

router.get('/escalations/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await escalationService.getStats(req.tenantAuth!.tenantId);
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/portal/escalations/resolved
router.delete('/escalations/resolved', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await escalationService.deleteResolved(req.tenantAuth!.tenantId);
    res.json({ deleted: count });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/portal/escalations/:eid
router.delete('/escalations/:eid', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.tenantAuth!.tenantId;
    const existing = await escalationRepository.findById(req.params.eid as string);
    if (!existing || existing.tenant_id !== tenantId) {
      res.status(404).json({ error: 'Escalation not found' });
      return;
    }

    await escalationService.deleteEscalation(req.params.eid as string);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

router.patch('/escalations/:eid', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.tenantAuth!.tenantId;
    const existing = await escalationRepository.findById(req.params.eid as string);
    if (!existing || existing.tenant_id !== tenantId) {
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

// --- Knowledge Base ---
router.get('/knowledge-base', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.tenantAuth!.tenantId;
    const search = req.query.search as string | undefined;
    const limit = Math.min(req.query.limit ? parseInt(req.query.limit as string, 10) : 50, 200);
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    if (isNaN(limit) || isNaN(offset) || limit < 1 || offset < 0) {
      res.status(400).json({ error: 'Invalid pagination parameters' });
      return;
    }

    const entries = await knowledgeBaseService.getEntries(tenantId, { search, limit, offset });
    res.json(entries);
  } catch (err) {
    next(err);
  }
});

router.post('/knowledge-base', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { question, answer } = req.body;
    if (!question || !answer) {
      res.status(400).json({ error: 'question and answer are required' });
      return;
    }
    if (question.length > MAX_KB_FIELD_LENGTH || answer.length > MAX_KB_FIELD_LENGTH) {
      res.status(400).json({ error: `question and answer must be at most ${MAX_KB_FIELD_LENGTH} characters` });
      return;
    }
    const entry = await knowledgeBaseService.createEntry(req.tenantAuth!.tenantId, req.body);
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

router.post('/knowledge-base/from-escalation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { escalation_id, question, answer } = req.body;
    if (!escalation_id || !question || !answer) {
      res.status(400).json({ error: 'escalation_id, question, and answer are required' });
      return;
    }
    if (question.length > MAX_KB_FIELD_LENGTH || answer.length > MAX_KB_FIELD_LENGTH) {
      res.status(400).json({ error: `question and answer must be at most ${MAX_KB_FIELD_LENGTH} characters` });
      return;
    }

    // Verify escalation belongs to this tenant
    const escalation = await escalationRepository.findById(escalation_id);
    if (!escalation || escalation.tenant_id !== req.tenantAuth!.tenantId) {
      res.status(404).json({ error: 'Escalation not found' });
      return;
    }

    const entry = await knowledgeBaseService.createFromEscalation(req.tenantAuth!.tenantId, escalation_id, req.body);
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

router.put('/knowledge-base/:kbId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await knowledgeBaseRepository.findById(req.params.kbId as string);
    if (!existing || existing.tenant_id !== req.tenantAuth!.tenantId) {
      res.status(404).json({ error: 'Knowledge base entry not found' });
      return;
    }

    const { question, answer } = req.body;
    if ((question !== undefined && question.length > MAX_KB_FIELD_LENGTH) ||
        (answer !== undefined && answer.length > MAX_KB_FIELD_LENGTH)) {
      res.status(400).json({ error: `question and answer must be at most ${MAX_KB_FIELD_LENGTH} characters` });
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

router.delete('/knowledge-base/:kbId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await knowledgeBaseRepository.findById(req.params.kbId as string);
    if (!existing || existing.tenant_id !== req.tenantAuth!.tenantId) {
      res.status(404).json({ error: 'Knowledge base entry not found' });
      return;
    }

    await knowledgeBaseService.deleteEntry(req.params.kbId as string);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// --- Analytics ---
const VALID_PERIODS = ['7d', '30d', '90d'];

function parsePeriod(value: unknown): AnalyticsPeriod {
  if (typeof value === 'string' && VALID_PERIODS.includes(value)) {
    return value as AnalyticsPeriod;
  }
  return '30d';
}

router.get('/analytics', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const dashboard = await analyticsService.getDashboard(req.tenantAuth!.tenantId, period);
    res.json(dashboard);
  } catch (err) {
    next(err);
  }
});

router.get('/analytics/summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const summary = await analyticsService.getSummary(req.tenantAuth!.tenantId, period);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

export { router as portalRoutes };
