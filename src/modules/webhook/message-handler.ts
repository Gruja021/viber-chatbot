import { logger } from '../../config/logger';
import { conversationService } from '../conversation/conversation.service';
import { chatwootService } from '../chatwoot/chatwoot.service';
import { aiService } from '../ai/ai.service';
import { isWithinWorkingHours, matchesHandoverKeyword } from '../business-hours/business-hours.service';
import { agentTimeoutService } from '../agent-timeout/agent-timeout.service';
import { aiCreditsService } from '../ai-credits/ai-credits.service';
import { escalationService } from '../escalation/escalation.service';
import { CreditType } from '../ai-credits/ai-credits.types';
import { AIResponse } from '../ai/ai.types';
import { PlatformSender, PlatformMessenger } from '../../types/platform';

/**
 * Handle a welcome/conversation-started event (platform-agnostic).
 */
export async function handleWelcomeMessage(
  tenant: any,
  sender: PlatformSender,
  messenger: PlatformMessenger
): Promise<void> {
  await conversationService.getOrCreate(tenant.id, sender.platform, sender.userId, sender.userName, tenant.session_timeout_hours);

  await messenger.sendTextMessage(tenant, sender.userId, `Dobrodošli! Kako vam mogu pomoći?`);

  logger.info({ tenantSlug: tenant.slug, platform: sender.platform, userId: sender.userId }, 'Conversation started');
}

/**
 * Handle an incoming text message (platform-agnostic).
 * Core routing: handover keyword → status checks → working hours → AI/Human mode.
 */
export async function handleIncomingMessage(
  tenant: any,
  sender: PlatformSender,
  text: string,
  messageToken: string | null,
  messenger: PlatformMessenger
): Promise<void> {
  const conversation = await conversationService.getOrCreate(
    tenant.id,
    sender.platform,
    sender.userId,
    sender.userName,
    tenant.session_timeout_hours
  );

  // 1. Save user message
  await conversationService.addMessage(
    conversation.id,
    'user',
    text,
    messageToken
  );

  // 2. HANDOVER KEYWORD CHECK → human_active, forward to Chatwoot
  const keywords = tenant.handover_keywords || [];
  if (keywords.length > 0 && matchesHandoverKeyword(text, keywords)) {
    await conversationService.setStatus(conversation.id, 'human_active');
    // Also set legacy handover flag for backward compat
    await conversationService.setHandover(conversation.id, 24 * 60);

    const chatwootConvId = await ensureChatwootConversation(tenant, conversation, sender);

    if (tenant.chatwoot_api_token && chatwootConvId) {
      await chatwootService.addInternalNote({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: chatwootConvId,
        content: `[Handover] Korisnik je zatražio razgovor sa agentom. Poruka: "${text}"`,
      });
    }

    // Log escalation (fire-and-forget)
    escalationService.logEscalation({
      tenant_id: tenant.id,
      conversation_id: conversation.id,
      escalation_type: 'handover_keyword',
      reason: `Handover keyword matched: "${text}"`,
      user_message: text,
    }).catch(err => logger.error({ err }, 'Failed to log handover keyword escalation'));

    const escalationMsg = sender.platform === 'web' && tenant.web_escalation_message
      ? tenant.web_escalation_message
      : 'Vaš zahtev je prosleđen našem timu. Agent će vam se javiti u najkraćem roku.';
    await messenger.sendTextMessage(tenant, sender.userId, escalationMsg);

    return;
  }

  // 3. STATUS: human_active → forward to Chatwoot only
  if (conversation.conversation_status === 'human_active') {
    if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
      await chatwootService.sendMessage({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: conversation.chatwoot_conversation_id,
        content: text,
        messageType: 'incoming',
      });
    }
    return;
  }

  // 4. STATUS: pending_human → forward to Chatwoot, restart timeout
  if (conversation.conversation_status === 'pending_human') {
    if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
      await chatwootService.sendMessage({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: conversation.chatwoot_conversation_id,
        content: text,
        messageType: 'incoming',
      });
    }

    // Restart agent timeout (use platform-specific timeout for web)
    const pendingTimeout = sender.platform === 'web'
      ? (tenant.web_agent_timeout_seconds ?? 0)
      : tenant.agent_timeout_seconds;
    await agentTimeoutService.startTimeout({
      conversationId: conversation.id,
      tenantId: tenant.id,
      platform: sender.platform,
      platformUserId: sender.userId,
      userMessage: text,
    }, pendingTimeout);

    return;
  }

  // 5. OFF-HOURS → AI responds (both modes)
  if (!isWithinWorkingHours(tenant)) {
    await handleOffHours(tenant, conversation, sender, text, messenger);
    return;
  }

  // 6. WITHIN WORKING HOURS — check mode (use platform-specific timeout for web)
  const effectiveTimeout = sender.platform === 'web'
    ? (tenant.web_agent_timeout_seconds ?? 0)
    : tenant.agent_timeout_seconds;

  if (effectiveTimeout === 0) {
    // AI-First Mode
    await handleAIFirstMode(tenant, conversation, sender, text, messenger);
  } else {
    // Human-First Mode
    await handleHumanFirstMode(tenant, conversation, sender, text, messenger, effectiveTimeout);
  }
}

/**
 * Off-hours handler (same for both modes):
 * AI responds immediately. If AI escalates, forward to Chatwoot for agent to see later.
 */
async function handleOffHours(
  tenant: any,
  conversation: any,
  sender: PlatformSender,
  text: string,
  messenger: PlatformMessenger
): Promise<void> {
  await ensureChatwootConversation(tenant, conversation, sender);

  // Log user message to Chatwoot
  if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
    await chatwootService.sendMessage({
      chatwootApiToken: tenant.chatwoot_api_token,
      chatwootAccountId: tenant.chatwoot_account_id!,
      conversationId: conversation.chatwoot_conversation_id,
      content: text,
      messageType: 'incoming',
    });
  }

  const aiResponse = await callAIWithCreditCheck(tenant, conversation, sender, text, messenger);
  if (!aiResponse) return; // Credit limit reached, fallback already sent

  if (aiResponse.shouldEscalate) {
    // AI can't handle → forward to Chatwoot for agent to see when they arrive
    await conversationService.setStatus(conversation.id, 'human_active');
    await conversationService.setHandover(conversation.id, 24 * 60);

    if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
      await chatwootService.addInternalNote({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: conversation.chatwoot_conversation_id,
        content: `[AI Escalation - off hours] ${aiResponse.escalationReason || 'AI ne može da reši pitanje'}`,
      });
    }

    // Log escalation (fire-and-forget)
    escalationService.logEscalation({
      tenant_id: tenant.id,
      conversation_id: conversation.id,
      escalation_type: 'off_hours',
      reason: aiResponse.escalationReason || 'AI ne može da reši pitanje',
      user_message: text,
    }).catch(err => logger.error({ err }, 'Failed to log off-hours escalation'));

    const offHoursEscalationMsg = sender.platform === 'web' && tenant.web_escalation_message
      ? tenant.web_escalation_message
      : aiResponse.text;
    await messenger.sendTextMessage(tenant, sender.userId, offHoursEscalationMsg);
    await conversationService.addMessage(conversation.id, 'assistant', offHoursEscalationMsg);
    return;
  }

  // AI resolved
  if (conversation.conversation_status !== 'ai_active') {
    await conversationService.setStatus(conversation.id, 'ai_active');
  }

  await messenger.sendTextMessage(tenant, sender.userId, aiResponse.text);
  await conversationService.addMessage(conversation.id, 'assistant', aiResponse.text);

  // Log AI response to Chatwoot
  if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
    await chatwootService.sendMessage({
      chatwootApiToken: tenant.chatwoot_api_token,
      chatwootAccountId: tenant.chatwoot_account_id!,
      conversationId: conversation.chatwoot_conversation_id,
      content: `[AI Bot] ${aiResponse.text}`,
      messageType: 'outgoing',
    });
  }

  logger.info(
    { tenantSlug: tenant.slug, platform: sender.platform, userId: sender.userId },
    'Off-hours message processed by AI'
  );
}

/**
 * AI-First Mode (agent_timeout_seconds == 0):
 * AI responds immediately. If AI escalates, hand over to human.
 */
async function handleAIFirstMode(
  tenant: any,
  conversation: any,
  sender: PlatformSender,
  text: string,
  messenger: PlatformMessenger
): Promise<void> {
  await ensureChatwootConversation(tenant, conversation, sender);

  // Log user message to Chatwoot
  if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
    await chatwootService.sendMessage({
      chatwootApiToken: tenant.chatwoot_api_token,
      chatwootAccountId: tenant.chatwoot_account_id!,
      conversationId: conversation.chatwoot_conversation_id,
      content: text,
      messageType: 'incoming',
    });
  }

  const aiResponse = await callAIWithCreditCheck(tenant, conversation, sender, text, messenger);
  if (!aiResponse) return; // Credit limit reached, fallback already sent

  if (aiResponse.shouldEscalate) {
    // Escalate to human
    await conversationService.setStatus(conversation.id, 'human_active');
    await conversationService.setHandover(conversation.id, 24 * 60);

    if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
      await chatwootService.addInternalNote({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: conversation.chatwoot_conversation_id,
        content: `[AI Escalation] ${aiResponse.escalationReason || 'AI ne može da reši pitanje'}`,
      });
    }

    // Log escalation (fire-and-forget)
    escalationService.logEscalation({
      tenant_id: tenant.id,
      conversation_id: conversation.id,
      escalation_type: 'ai_escalation',
      reason: aiResponse.escalationReason || 'AI ne može da reši pitanje',
      user_message: text,
    }).catch(err => logger.error({ err }, 'Failed to log AI escalation'));

    const aiEscalationMsg = sender.platform === 'web' && tenant.web_escalation_message
      ? tenant.web_escalation_message
      : aiResponse.text;
    await messenger.sendTextMessage(tenant, sender.userId, aiEscalationMsg);
    await conversationService.addMessage(conversation.id, 'assistant', aiEscalationMsg);
    return;
  }

  // AI resolved
  await messenger.sendTextMessage(tenant, sender.userId, aiResponse.text);
  await conversationService.addMessage(conversation.id, 'assistant', aiResponse.text);

  // Log AI response to Chatwoot
  if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
    await chatwootService.sendMessage({
      chatwootApiToken: tenant.chatwoot_api_token,
      chatwootAccountId: tenant.chatwoot_account_id!,
      conversationId: conversation.chatwoot_conversation_id,
      content: `[AI Bot] ${aiResponse.text}`,
      messageType: 'outgoing',
    });
  }

  logger.info(
    { tenantSlug: tenant.slug, platform: sender.platform, userId: sender.userId },
    'AI-First message processed'
  );
}

/**
 * Human-First Mode (agent_timeout_seconds > 0):
 * Route to Chatwoot first, wait for agent. If no agent responds within timeout, AI takes over.
 */
async function handleHumanFirstMode(
  tenant: any,
  conversation: any,
  sender: PlatformSender,
  text: string,
  messenger: PlatformMessenger,
  effectiveTimeout?: number
): Promise<void> {
  const timeoutSeconds = effectiveTimeout ?? tenant.agent_timeout_seconds;
  // If no Chatwoot configured, fallback to AI
  if (!tenant.chatwoot_api_token) {
    await handleAIFirstMode(tenant, conversation, sender, text, messenger);
    return;
  }

  // If AI already took over (after agent timeout), continue with AI
  if (conversation.conversation_status === 'ai_active') {
    await handleAIFirstMode(tenant, conversation, sender, text, messenger);
    return;
  }

  const chatwootConvId = await ensureChatwootConversation(tenant, conversation, sender);

  if (chatwootConvId) {
    await chatwootService.sendMessage({
      chatwootApiToken: tenant.chatwoot_api_token,
      chatwootAccountId: tenant.chatwoot_account_id!,
      conversationId: chatwootConvId,
      content: text,
      messageType: 'incoming',
    });

    await conversationService.setStatus(conversation.id, 'pending_human');
    await conversationService.setPendingAgent(conversation.id);

    await agentTimeoutService.startTimeout({
      conversationId: conversation.id,
      tenantId: tenant.id,
      platform: sender.platform,
      platformUserId: sender.userId,
      userMessage: text,
    }, timeoutSeconds);

    return;
  }

  // No Chatwoot conversation possible, fallback to AI
  await handleAIFirstMode(tenant, conversation, sender, text, messenger);
}

/**
 * Call AI with credit check. Returns null if credits are exhausted (fallback already sent).
 */
async function callAIWithCreditCheck(
  tenant: any,
  conversation: any,
  sender: PlatformSender,
  text: string,
  messenger: PlatformMessenger
): Promise<AIResponse | null> {
  // Pre-check: monthly limit and per-conversation limit
  const model = tenant.openai_model || 'gpt-4o-mini';
  const creditCheck = await aiCreditsService.checkCredits(
    tenant.id,
    conversation.id,
    'text_response',
    model
  );

  if (!creditCheck.allowed) {
    logger.info({ tenantId: tenant.id, conversationId: conversation.id, reason: creditCheck.reason }, 'AI credit limit reached');

    const fallbackMsg = creditCheck.reason || 'Trenutno nismo u mogućnosti da odgovorimo automatski. Vaša poruka je prosleđena našem timu.';
    await messenger.sendTextMessage(tenant, sender.userId, fallbackMsg);
    await conversationService.addMessage(conversation.id, 'assistant', fallbackMsg);

    // Escalate to Chatwoot if available
    const chatwootConvId = await ensureChatwootConversation(tenant, conversation, sender);
    if (tenant.chatwoot_api_token && chatwootConvId) {
      await chatwootService.addInternalNote({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: chatwootConvId,
        content: `[AI Credit Limit] Mesečni AI kredit limit dostignut. Poruka korisnika: "${text}"`,
      });
      await conversationService.setStatus(conversation.id, 'human_active');
      await conversationService.setHandover(conversation.id, 24 * 60);
    }

    // Log escalation (fire-and-forget)
    escalationService.logEscalation({
      tenant_id: tenant.id,
      conversation_id: conversation.id,
      escalation_type: 'credit_limit',
      reason: creditCheck.reason || 'Monthly AI credit limit reached',
      user_message: text,
    }).catch(err => logger.error({ err }, 'Failed to log credit limit escalation'));

    return null;
  }

  // Call AI
  const recentMessages = await conversationService.getRecentMessages(conversation.id, 20);
  const aiResponse = await aiService.generateResponse(tenant, recentMessages, text);

  // Determine credit type and deduct
  const creditType: CreditType = aiResponse.usedDatabaseSearch ? 'database_search' : 'text_response';
  await aiCreditsService.deductCredits(
    tenant.id,
    conversation.id,
    creditType,
    aiResponse.tokenUsage,
    model
  );

  return aiResponse;
}

export async function ensureChatwootConversation(
  tenant: any,
  conversation: any,
  sender: PlatformSender
): Promise<number | null> {
  if (!tenant.chatwoot_api_token) return null;

  if (conversation.chatwoot_conversation_id) {
    return conversation.chatwoot_conversation_id;
  }

  try {
    const chatwootConvId = await chatwootService.findOrCreateConversation({
      chatwootApiToken: tenant.chatwoot_api_token,
      chatwootAccountId: tenant.chatwoot_account_id!,
      inboxId: tenant.chatwoot_inbox_id!,
      contactName: sender.userName,
      identifier: `${sender.platform}:${sender.userId}`,
    });

    if (chatwootConvId) {
      await conversationService.setChatwootConversationId(conversation.id, chatwootConvId);
      conversation.chatwoot_conversation_id = chatwootConvId;
    }

    return chatwootConvId;
  } catch (err) {
    logger.error({ err, tenantId: tenant.id }, 'Failed to create Chatwoot conversation, continuing without CRM');
    return null;
  }
}
