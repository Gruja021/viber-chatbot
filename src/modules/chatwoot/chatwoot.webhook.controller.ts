import { Request, Response } from 'express';
import { logger } from '../../config/logger';
import { conversationService } from '../conversation/conversation.service';
import { agentTimeoutService } from '../agent-timeout/agent-timeout.service';
import { viberService } from '../webhook/viber.service';
import { telegramService } from '../webhook/telegram.service';
import { whatsappService } from '../webhook/whatsapp.service';
import { webChatService } from '../web-chat/web-chat.service';
import { tenantService } from '../tenant/tenant.service';
import { chatwootService } from './chatwoot.service';

/**
 * Handle incoming Chatwoot webhooks.
 * Listens for agent responses and forwards them to the correct platform (Viber or Telegram).
 * Also handles conversation_resolved events to close conversations.
 */
export async function handleChatwootWebhook(req: Request, res: Response) {
  // Always acknowledge immediately
  res.status(200).json({ status: 'ok' });

  try {
    const payload = req.body;

    // Handle conversation_resolved event
    if (payload.event === 'conversation_status_changed' && payload.status === 'resolved') {
      await handleConversationResolved(payload);
      return;
    }

    // Only handle message_created events
    if (payload.event !== 'message_created') return;

    // Only handle outgoing messages (agent responses)
    if (payload.message_type !== 'outgoing') return;

    // Ignore private/internal notes — these are for agents only, not for the customer
    if (payload.private === true) return;

    // Ignore bot messages (our own AI responses forwarded to Chatwoot)
    if (payload.sender?.type === 'agent_bot') return;
    if (typeof payload.content === 'string' && payload.content.startsWith('[AI Bot')) return;

    const chatwootConversationId = payload.conversation?.id;
    if (!chatwootConversationId) return;

    const content = payload.content;
    if (!content) return;

    // Resolve tenant from Chatwoot account_id for tenant-safe lookup
    const chatwootAccountId = payload.account?.id;
    let tenant = null;
    if (chatwootAccountId) {
      tenant = await tenantService.getByChatwootAccountId(chatwootAccountId);
    }

    const tenantId = tenant?.id;

    logger.info({ chatwootConversationId, chatwootAccountId, tenantId }, 'Agent response received from Chatwoot');

    // Find our conversation by Chatwoot conversation ID (scoped to tenant when available)
    const conversation = await conversationService.findByChatwootConversationId(chatwootConversationId, tenantId);
    if (!conversation) {
      logger.warn({ chatwootConversationId, tenantId }, 'No conversation found for Chatwoot ID');
      return;
    }

    // Cancel the timeout (agent responded in time)
    await agentTimeoutService.cancelTimeout(conversation.id);

    // Clear pending agent state and set human_active
    await conversationService.clearPendingAgent(conversation.id);
    await conversationService.setStatus(conversation.id, 'human_active');

    // Load full tenant (with tokens) if not already loaded, or if lookup was without account_id
    if (!tenant) {
      tenant = await tenantService.getById(conversation.tenant_id);
    }
    if (!tenant) {
      logger.warn({ tenantId: conversation.tenant_id }, 'Tenant not found for Chatwoot webhook');
      return;
    }

    // Invalidate cache so next message picks up human_active status
    await conversationService.invalidateCache(conversation.tenant_id, conversation.platform, conversation.platform_user_id);

    // Forward agent message to the correct platform
    if (conversation.platform === 'web') {
      webChatService.sendMessage(tenant.id, conversation.platform_user_id, content, 'agent');
    } else if (conversation.platform === 'whatsapp' && tenant.whatsapp_access_token && tenant.whatsapp_phone_number_id) {
      await whatsappService.sendTextMessage(
        tenant.whatsapp_access_token,
        tenant.whatsapp_phone_number_id,
        conversation.platform_user_id,
        content
      );
    } else if (conversation.platform === 'telegram' && tenant.telegram_bot_token) {
      await telegramService.sendTextMessage(
        tenant.telegram_bot_token,
        conversation.platform_user_id,
        content
      );
    } else {
      await viberService.sendTextMessage({
        authToken: tenant.viber_auth_token!,
        receiverId: conversation.platform_user_id,
        text: content,
        senderName: tenant.firm_name,
      });
    }

    // Save agent message in our messages table
    await conversationService.addMessage(conversation.id, 'assistant', content, null, {
      source: 'chatwoot_agent',
    });

    logger.info(
      { conversationId: conversation.id, chatwootConversationId, platform: conversation.platform },
      'Agent response forwarded'
    );
  } catch (err) {
    logger.error({ err }, 'Error processing Chatwoot webhook');
  }
}

async function handleConversationResolved(payload: any): Promise<void> {
  const chatwootConversationId = payload.id || payload.conversation?.id;
  if (!chatwootConversationId) return;

  // Resolve tenant from Chatwoot account_id for tenant-safe lookup
  const chatwootAccountId = payload.account?.id;
  let tenantId: string | undefined;
  if (chatwootAccountId) {
    const tenant = await tenantService.getByChatwootAccountId(chatwootAccountId);
    tenantId = tenant?.id;
  }

  logger.info({ chatwootConversationId, chatwootAccountId, tenantId }, 'Conversation resolved in Chatwoot');

  const conversation = await conversationService.findByChatwootConversationId(chatwootConversationId, tenantId);
  if (!conversation) {
    logger.warn({ chatwootConversationId, tenantId }, 'No conversation found for resolved Chatwoot ID');
    return;
  }

  // If conversation is waiting for a human agent (human_active or pending_human),
  // do NOT close it — reopen in Chatwoot so the agent can still respond.
  // This prevents auto-resolve from closing conversations over weekends/holidays.
  // Limit: only reopen once to avoid infinite reopen loops.
  if (conversation.conversation_status === 'pending_human') {
    if ((conversation.reopen_count || 0) >= 1) {
      logger.info(
        { conversationId: conversation.id, chatwootConversationId, reopenCount: conversation.reopen_count },
        'Reopen limit reached — closing conversation'
      );
      // Fall through to close below
    } else {
      logger.info(
        { conversationId: conversation.id, chatwootConversationId, status: conversation.conversation_status },
        'Conversation awaiting agent — reopening instead of closing'
      );

      const tenant = await tenantService.getById(conversation.tenant_id);
      if (tenant?.chatwoot_api_token && tenant.chatwoot_account_id) {
        const reopened = await chatwootService.reopenConversation({
          chatwootApiToken: tenant.chatwoot_api_token,
          chatwootAccountId: tenant.chatwoot_account_id,
          conversationId: chatwootConversationId,
        });

        if (reopened) {
          await conversationService.incrementReopenCount(conversation.id);
          await chatwootService.addInternalNote({
            chatwootApiToken: tenant.chatwoot_api_token,
            chatwootAccountId: tenant.chatwoot_account_id,
            conversationId: chatwootConversationId,
            content: '[System] Konverzacija je automatski ponovo otvorena jer korisnik čeka odgovor radnika.',
          });
        }
      }

      return;
    }
  }

  await conversationService.setStatus(conversation.id, 'closed');
  await conversationService.invalidateCache(
    conversation.tenant_id,
    conversation.platform,
    conversation.platform_user_id
  );

  logger.info({ conversationId: conversation.id, chatwootConversationId }, 'Conversation closed via Chatwoot resolve');
}
