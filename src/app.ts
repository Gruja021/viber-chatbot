import crypto from 'crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env';
import { errorHandler } from './middleware/error-handler';
import { webhookRateLimiter, apiRateLimiter } from './middleware/rate-limiter';
import { tenantRoutes } from './modules/tenant/tenant.routes';
import { connectorRoutes } from './modules/connector/connector.routes';
import { escalationRoutes } from './modules/escalation/escalation.routes';
import { knowledgeBaseRoutes } from './modules/knowledge-base/knowledge-base.routes';
import { analyticsRoutes } from './modules/analytics/analytics.routes';
import { webhookRoutes } from './modules/webhook/webhook.routes';
import { chatwootWebhookRoutes } from './modules/chatwoot/chatwoot.webhook.routes';
import { telegramRoutes } from './modules/webhook/telegram.routes';
import { whatsappRoutes } from './modules/webhook/whatsapp.routes';
import { webRoutes } from './modules/web-chat/web.routes';
import { portalRoutes } from './modules/portal/portal.routes';
import { mediaStorageRoutes } from './modules/media-storage/media-storage.routes';
import { configRoutes } from './modules/config/config.routes';
import { checkDatabaseConnection } from './config/database';
import { checkRedisConnection } from './config/redis';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());

// CORS — read allowed origins from env variable
const corsOrigins = env.CORS_ORIGIN.split(',').map(o => o.trim()).filter(Boolean);
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));

// Raw body capture for signature verification — must come before express.json()
app.use('/api/viber', express.json({
  limit: '100kb',
  verify: (req: express.Request, _res, buf) => {
    req.rawBody = buf;
  },
}));

app.use('/api/whatsapp', express.json({
  limit: '100kb',
  verify: (req: express.Request, _res, buf) => {
    req.rawBody = buf;
  },
}));

// Explicit body size limit
app.use(express.json({ limit: '100kb' }));

// Health check — public endpoint returns only status; details require admin auth
app.get('/health', async (req, res) => {
  const [db, redisOk] = await Promise.all([
    checkDatabaseConnection(),
    checkRedisConnection(),
  ]);
  const healthy = db && redisOk;

  // Check if admin token is provided for detailed response
  const token = req.headers.authorization?.replace('Bearer ', '');
  const isAdmin = token && token.length === env.ADMIN_API_TOKEN.length
    && crypto.timingSafeEqual(Buffer.from(token, 'utf8'), Buffer.from(env.ADMIN_API_TOKEN, 'utf8'));

  if (isAdmin) {
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      database: db ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  } else {
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
    });
  }
});

// Routes
app.use('/api/tenants', apiRateLimiter, tenantRoutes);
app.use('/api/tenants/:id/connectors', apiRateLimiter, connectorRoutes);
app.use('/api/tenants/:id/escalations', apiRateLimiter, escalationRoutes);
app.use('/api/tenants/:id/knowledge-base', apiRateLimiter, knowledgeBaseRoutes);
app.use('/api/tenants/:id/analytics', apiRateLimiter, analyticsRoutes);
app.use('/api/viber/webhook', webhookRateLimiter);
app.use('/api/viber', webhookRoutes);
app.use('/api/telegram', webhookRateLimiter, telegramRoutes);
app.use('/api/whatsapp', webhookRateLimiter, whatsappRoutes);
app.use('/api/chatwoot', webhookRateLimiter, chatwootWebhookRoutes);
app.use('/api/web', apiRateLimiter, webRoutes);
app.use('/api/portal', apiRateLimiter, portalRoutes);
app.use('/api/media-storage', apiRateLimiter, mediaStorageRoutes);
app.use('/api/config', apiRateLimiter, configRoutes);

// Global error handler
app.use(errorHandler);

export { app };
