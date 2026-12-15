import Redis from 'ioredis';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { agentTimeoutService } from './agent-timeout.service';
import { conversationService } from '../conversation/conversation.service';
import { aiService } from '../ai/ai.service';
import { viberService } from '../webhook/viber.service';
import { telegramService } from '../webhook/telegram.service';
import { whatsappService } from '../webhook/whatsapp.service';
import { webChatService } from '../web-chat/web-chat.service';
import { chatwootService } from '../chatwoot/chatwoot.service';
import { tenantService } from '../tenant/tenant.service';
import { aiCreditsService } from '../ai-credits/ai-credits.service';
import { CreditType } from '../ai-credits/ai-credits.types';

const KEY_PREFIX = 'agent_timeout:';

let subscriber: Redis | null = null;

/**
 * Start listening for Redis keyspace expiry events.
 * When an agent_timeout key expires, trigger AI fallback.
 */
export async function startAgentTimeoutListener(): Promise<void> {
  subscriber = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      return Math.min(times * 200, 5000);
    },
  });

  // Enable keyspace notifications for expired events
  await subscriber.config('SET', 'notify-keyspace-events', 'Ex');

  // Subscribe to expired key events on db 0
  await subscriber.subscribe('__keyevent@0__:expired');

  subscriber.on('message', async (_channel: string, expiredKey: string) => {
    // Only handle agent_timeout keys (not data keys)
    if (!expiredKey.startsWith(KEY_PREFIX) || expiredKey.startsWith('agent_timeout:data:')) {
      return;
    }

    const conversationId = expiredKey.slice(KEY_PREFIX.length);
    logger.info({ conversationId }, 'Agent timeout expired, triggering AI fallback');

    try {
      await handleTimeoutExpiry(conversationId);
    } catch (err) {
      logger.error({ err, conversationId }, 'Error handling agent timeout expiry');
    }
  });

  subscriber.on('error', (err) => {
    logger.error({ err }, 'Agent timeout subscriber error');
  });

  logger.info('Agent timeout listener started');
}

async function sendPlatformMessage(
  tenant: any,
  platform: string,
  platformUserId: string,
  text: string
): Promise<void> {
  if (platform === 'web') {
    webChatService.sendMessage(tenant.id, platformUserId, text, 'bot');
  } else if (platform === 'whatsapp' && tenant.whatsapp_access_token && tenant.whatsapp_phone_number_id) {
    await whatsappService.sendTextMessage(tenant.whatsapp_access_token, tenant.whatsapp_phone_number_id, platformUserId, text);
  } else if (platform === 'telegram' && tenant.telegram_bot_token) {
    await telegramService.sendTextMessage(tenant.telegram_bot_token, platformUserId, text);
  } else {
    await viberService.sendTextMessage({
      authToken: tenant.viber_auth_token,
      receiverId: platformUserId,
      text,
      senderName: tenant.firm_name,
    });
  }
}

async function handleTimeoutExpiry(conversationId: string): Promise<void> {
  // 1. Get timeout data
  const data = await agentTimeoutService.getTimeoutData(conversationId);
  if (!data) {
    logger.warn({ conversationId }, 'No timeout data found, skipping AI fallback');
    return;
  }

  // 2. Clear pending agent state and set status to ai_active
  await conversationService.clearPendingAgent(data.conversationId);
  await conversationService.setStatus(data.conversationId, 'ai_active');
  await conversationService.invalidateCache(data.tenantId, data.platform, data.platformUserId);

  // 3. Load tenant for AI generation
  const tenant = await tenantService.getById(data.tenantId);
  if (!tenant) {
    logger.warn({ tenantId: data.tenantId }, 'Tenant not found for timeout fallback');
    return;
  }

  // 4. Credit check before AI call
  const creditCheck = await aiCreditsService.checkCredits(data.tenantId, data.conversationId, 'text_response');
  if (!creditCheck.allowed) {
    logger.info({ tenantId: data.tenantId, conversationId }, 'AI credit limit reached on agent timeout fallback');
    const fallbackMsg = creditCheck.reason || 'Vaša poruka je prosleđena našem timu. Javićemo vam se uskoro.';
    await sendPlatformMessage(tenant, data.platform, data.platformUserId, fallbackMsg);
    await conversationService.addMessage(data.conversationId, 'assistant', fallbackMsg);
    await conversationService.setStatus(data.conversationId, 'human_active');
    return;
  }

  // 5. Generate AI response
  const recentMessages = await conversationService.getRecentMessages(data.conversationId, 20);
  const aiResponse = await aiService.generateResponse(tenant, recentMessages, data.userMessage);

  // 6. Deduct credits
  const creditType: CreditType = aiResponse.usedDatabaseSearch ? 'database_search' : 'text_response';
  const model = tenant.openai_model || 'gpt-4o-mini';
  await aiCreditsService.deductCredits(data.tenantId, data.conversationId, creditType, aiResponse.tokenUsage, model);

  // 7. Send to correct platform
  await sendPlatformMessage(tenant, data.platform, data.platformUserId, aiResponse.text);

  // 8. Save assistant message
  await conversationService.addMessage(data.conversationId, 'assistant', aiResponse.text);

  // 9. If AI escalates, set human_active
  if (aiResponse.shouldEscalate) {
    await conversationService.setStatus(data.conversationId, 'human_active');
  }

  // 10. Log in Chatwoot if available
  if (tenant.chatwoot_api_token) {
    const conversation = await conversationService.getOrCreate(
      data.tenantId,
      data.platform,
      data.platformUserId,
      null
    );

    if (conversation.chatwoot_conversation_id) {
      await chatwootService.sendMessage({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: conversation.chatwoot_conversation_id,
        content: `[AI Bot - agent timeout] ${aiResponse.text}`,
        messageType: 'outgoing',
      });
    }
  }

  logger.info({ conversationId: data.conversationId }, 'AI fallback sent after agent timeout');
}

export function stopAgentTimeoutListener(): void {
  if (subscriber) {
    subscriber.disconnect();
    subscriber = null;
    logger.info('Agent timeout listener stopped');
  }
}
