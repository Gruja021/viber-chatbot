import { Router, Request, Response, NextFunction } from 'express';
import { adminAuth } from '../../middleware/admin-auth';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { handleWhatsAppWebhook } from './whatsapp.controller';
import { verifyWebhookSignature, whatsappService } from './whatsapp.service';
import { tenantService } from '../tenant/tenant.service';

const router = Router();

// Warn at startup if WhatsApp security is not configured
if (!env.WHATSAPP_APP_SECRET) {
  logger.warn('WHATSAPP_APP_SECRET is not configured — webhook signature verification is disabled. Set this in production!');
}

// WhatsApp webhook signature verification middleware
function whatsappSignatureAuth(req: Request, res: Response, next: NextFunction): void {
  if (!env.WHATSAPP_APP_SECRET) {
    // No app secret configured — skip signature verification
    next();
    return;
  }

  const signature = req.headers['x-hub-signature-256'] as string | undefined;
  if (!req.rawBody || !verifyWebhookSignature(env.WHATSAPP_APP_SECRET, signature, req.rawBody)) {
    logger.warn('Invalid WhatsApp webhook signature');
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  next();
}

// GET /api/whatsapp/webhook — Meta challenge-response verification
router.get('/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'] as string;
  const token = req.query['hub.verify_token'] as string;
  const challenge = req.query['hub.challenge'] as string;

  if (!env.WHATSAPP_VERIFY_TOKEN) {
    logger.warn('WHATSAPP_VERIFY_TOKEN is not configured — cannot verify webhook');
    res.status(403).json({ error: 'Verification not configured' });
    return;
  }

  if (mode === 'subscribe' && token === env.WHATSAPP_VERIFY_TOKEN) {
    logger.info('WhatsApp webhook verified');
    res.status(200).send(challenge);
    return;
  }

  logger.warn({ mode }, 'WhatsApp webhook verification failed');
  res.status(403).json({ error: 'Verification failed' });
});

// POST /api/whatsapp/webhook — receive messages
router.post(
  '/webhook',
  whatsappSignatureAuth,
  handleWhatsAppWebhook
);

// POST /api/whatsapp/test-message — admin-only test endpoint
router.post('/test-message', adminAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { tenant_id, to } = req.body;
    if (!tenant_id || !to) {
      res.status(400).json({ error: 'tenant_id and to are required' });
      return;
    }

    const tenant = await tenantService.getById(tenant_id);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found' });
      return;
    }

    if (!tenant.whatsapp_access_token || !tenant.whatsapp_phone_number_id) {
      res.status(400).json({ error: 'Tenant has no WhatsApp credentials configured' });
      return;
    }

    await whatsappService.sendTextMessage(
      tenant.whatsapp_access_token,
      tenant.whatsapp_phone_number_id,
      to,
      `Test message from ${tenant.firm_name}. WhatsApp setup is working!`
    );

    res.json({ message: 'Test message sent', phone_number_id: tenant.whatsapp_phone_number_id });
  } catch (err) {
    next(err);
  }
});

export { router as whatsappRoutes };
