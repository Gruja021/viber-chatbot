import { logger } from '../../config/logger';
import { handleIncomingMessage } from '../webhook/message-handler';
import { PlatformSender } from '../../types/platform';
import { webMessenger } from './web.messenger';
import { Tenant } from '../tenant/tenant.model';

/**
 * Handle an incoming web chat message from Socket.io.
 * Analogous to webhook.controller.ts for Viber.
 */
export async function handleWebChatMessage(
  tenant: Tenant,
  sessionId: string,
  text: string
): Promise<void> {
  const shortId = sessionId.substring(0, 8);
  const sender: PlatformSender = {
    platform: 'web',
    userId: sessionId,
    userName: `Web User ${shortId}`,
  };

  logger.info(
    { tenantSlug: tenant.slug, sessionId: shortId },
    'Web chat message received'
  );

  await handleIncomingMessage(tenant, sender, text, null, webMessenger);
}
