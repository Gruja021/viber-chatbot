import { handleChatwootWebhook } from '../chatwoot.webhook.controller';
import { conversationService } from '../../conversation/conversation.service';
import { agentTimeoutService } from '../../agent-timeout/agent-timeout.service';
import { viberService } from '../../webhook/viber.service';
import { telegramService } from '../../webhook/telegram.service';
import { whatsappService } from '../../webhook/whatsapp.service';
import { webChatService } from '../../web-chat/web-chat.service';
import { tenantService } from '../../tenant/tenant.service';
import { chatwootService } from '../chatwoot.service';

jest.mock('../../conversation/conversation.service');
jest.mock('../../agent-timeout/agent-timeout.service');
jest.mock('../../webhook/viber.service');
jest.mock('../../webhook/telegram.service');
jest.mock('../../webhook/whatsapp.service', () => ({
  whatsappService: { sendTextMessage: jest.fn() },
}));
jest.mock('../../web-chat/web-chat.service');
jest.mock('../../tenant/tenant.service');
jest.mock('../chatwoot.service');

const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;
const mockAgentTimeoutService = agentTimeoutService as jest.Mocked<typeof agentTimeoutService>;
const mockViberService = viberService as jest.Mocked<typeof viberService>;
const mockTelegramService = telegramService as jest.Mocked<typeof telegramService>;
const mockWhatsAppService = whatsappService as jest.Mocked<typeof whatsappService>;
const mockWebChatService = webChatService as jest.Mocked<typeof webChatService>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;
const mockChatwootService = chatwootService as jest.Mocked<typeof chatwootService>;

const makeRes = () => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

const makeReq = (body: any) => ({ body } as any);

describe('chatwoot.webhook.controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('acknowledges with 200 immediately', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({}), res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ status: 'ok' });
  });

  it('ignores non-message_created events', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({ event: 'conversation_created' }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('ignores incoming messages (non-outgoing)', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'incoming',
    }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('ignores agent_bot sender type', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'agent_bot' },
      conversation: { id: 42 },
      content: 'Bot reply',
    }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('ignores messages starting with [AI Bot', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user' },
      conversation: { id: 42 },
      content: '[AI Bot - agent timeout] Some AI response',
    }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('processes agent response for Viber: cancels timeout, sets human_active, forwards to Viber, saves message', async () => {
    const conversation = {
      id: 'conv-1',
      tenant_id: 't-1',
      platform: 'viber' as const,
      platform_user_id: 'user-1',
      platform_user_name: 'User',
      chatwoot_conversation_id: 42,
      is_handover: false,
      handover_until: null,
      pending_agent_response: true,
      agent_routed_at: new Date(),
      conversation_status: 'pending_human',
      created_at: new Date(),
      updated_at: new Date(),
    };

    const tenant = {
      id: 't-1',
      slug: 'test',
      firm_name: 'Test Firm',
      viber_auth_token: 'vtoken',
      telegram_bot_token: null,
    };

    mockTenantService.getByChatwootAccountId.mockResolvedValue(tenant as any);
    mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
    mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
    mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
    mockConversationService.setStatus.mockResolvedValue(undefined);
    mockConversationService.invalidateCache.mockResolvedValue(undefined);
    mockViberService.sendTextMessage.mockResolvedValue(undefined);
    mockConversationService.addMessage.mockResolvedValue({} as any);

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user', name: 'Agent Name' },
      account: { id: 1 },
      conversation: { id: 42 },
      content: 'Agent reply here',
    }), res);

    expect(mockTenantService.getByChatwootAccountId).toHaveBeenCalledWith(1);
    expect(mockConversationService.findByChatwootConversationId).toHaveBeenCalledWith(42, 't-1');
    expect(mockAgentTimeoutService.cancelTimeout).toHaveBeenCalledWith('conv-1');
    expect(mockConversationService.clearPendingAgent).toHaveBeenCalledWith('conv-1');
    expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
    expect(mockConversationService.invalidateCache).toHaveBeenCalledWith('t-1', 'viber', 'user-1');
    expect(mockViberService.sendTextMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        authToken: 'vtoken',
        receiverId: 'user-1',
        text: 'Agent reply here',
        senderName: 'Test Firm',
      })
    );
    expect(mockConversationService.addMessage).toHaveBeenCalledWith(
      'conv-1', 'assistant', 'Agent reply here', null, { source: 'chatwoot_agent' }
    );
  });

  it('processes agent response for Telegram: forwards to Telegram', async () => {
    const conversation = {
      id: 'conv-2',
      tenant_id: 't-1',
      platform: 'telegram' as const,
      platform_user_id: '789',
      platform_user_name: 'TG User',
      chatwoot_conversation_id: 55,
      is_handover: false,
      handover_until: null,
      pending_agent_response: true,
      agent_routed_at: new Date(),
      conversation_status: 'pending_human',
      created_at: new Date(),
      updated_at: new Date(),
    };

    const tenant = {
      id: 't-1',
      slug: 'test',
      firm_name: 'Test Firm',
      viber_auth_token: null,
      telegram_bot_token: 'tg-token',
    };

    mockTenantService.getByChatwootAccountId.mockResolvedValue(tenant as any);
    mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
    mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
    mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
    mockConversationService.setStatus.mockResolvedValue(undefined);
    mockConversationService.invalidateCache.mockResolvedValue(undefined);
    mockTelegramService.sendTextMessage.mockResolvedValue(undefined);
    mockConversationService.addMessage.mockResolvedValue({} as any);

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user', name: 'Agent' },
      account: { id: 1 },
      conversation: { id: 55 },
      content: 'Telegram agent reply',
    }), res);

    expect(mockConversationService.findByChatwootConversationId).toHaveBeenCalledWith(55, 't-1');
    expect(mockTelegramService.sendTextMessage).toHaveBeenCalledWith(
      'tg-token', '789', 'Telegram agent reply'
    );
    expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockConversationService.addMessage).toHaveBeenCalledWith(
      'conv-2', 'assistant', 'Telegram agent reply', null, { source: 'chatwoot_agent' }
    );
  });

  it('processes agent response for Web: forwards via webChatService', async () => {
    const conversation = {
      id: 'conv-3',
      tenant_id: 't-1',
      platform: 'web' as const,
      platform_user_id: 'session-abc',
      platform_user_name: 'Web User abc',
      chatwoot_conversation_id: 77,
      is_handover: false,
      handover_until: null,
      pending_agent_response: true,
      agent_routed_at: new Date(),
      conversation_status: 'pending_human',
      created_at: new Date(),
      updated_at: new Date(),
    };

    const tenant = {
      id: 't-1',
      slug: 'test',
      firm_name: 'Test Firm',
      viber_auth_token: null,
      telegram_bot_token: null,
    };

    mockTenantService.getByChatwootAccountId.mockResolvedValue(tenant as any);
    mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
    mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
    mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
    mockConversationService.setStatus.mockResolvedValue(undefined);
    mockConversationService.invalidateCache.mockResolvedValue(undefined);
    mockWebChatService.sendMessage.mockReturnValue(true);
    mockConversationService.addMessage.mockResolvedValue({} as any);

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user', name: 'Agent' },
      account: { id: 1 },
      conversation: { id: 77 },
      content: 'Web agent reply',
    }), res);

    expect(mockWebChatService.sendMessage).toHaveBeenCalledWith(
      't-1', 'session-abc', 'Web agent reply', 'agent'
    );
    expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockTelegramService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockConversationService.addMessage).toHaveBeenCalledWith(
      'conv-3', 'assistant', 'Web agent reply', null, { source: 'chatwoot_agent' }
    );
  });

  it('processes agent response for WhatsApp: forwards via whatsappService', async () => {
    const conversation = {
      id: 'conv-4',
      tenant_id: 't-1',
      platform: 'whatsapp' as const,
      platform_user_id: '381601234567',
      platform_user_name: 'WA User',
      chatwoot_conversation_id: 88,
      is_handover: false,
      handover_until: null,
      pending_agent_response: true,
      agent_routed_at: new Date(),
      conversation_status: 'pending_human',
      created_at: new Date(),
      updated_at: new Date(),
    };

    const tenant = {
      id: 't-1',
      slug: 'test',
      firm_name: 'Test Firm',
      viber_auth_token: null,
      telegram_bot_token: null,
      whatsapp_access_token: 'wa-token',
      whatsapp_phone_number_id: '123456789',
    };

    mockTenantService.getByChatwootAccountId.mockResolvedValue(tenant as any);
    mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
    mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
    mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
    mockConversationService.setStatus.mockResolvedValue(undefined);
    mockConversationService.invalidateCache.mockResolvedValue(undefined);
    mockWhatsAppService.sendTextMessage.mockResolvedValue(undefined);
    mockConversationService.addMessage.mockResolvedValue({} as any);

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user', name: 'Agent' },
      account: { id: 1 },
      conversation: { id: 88 },
      content: 'WhatsApp agent reply',
    }), res);

    expect(mockWhatsAppService.sendTextMessage).toHaveBeenCalledWith(
      'wa-token', '123456789', '381601234567', 'WhatsApp agent reply'
    );
    expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockTelegramService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockConversationService.addMessage).toHaveBeenCalledWith(
      'conv-4', 'assistant', 'WhatsApp agent reply', null, { source: 'chatwoot_agent' }
    );
  });

  it('does nothing when conversation not found', async () => {
    mockTenantService.getByChatwootAccountId.mockResolvedValue(null);
    mockConversationService.findByChatwootConversationId.mockResolvedValue(null);

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user' },
      account: { id: 99 },
      conversation: { id: 999 },
      content: 'Agent reply',
    }), res);

    expect(mockAgentTimeoutService.cancelTimeout).not.toHaveBeenCalled();
    expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockTelegramService.sendTextMessage).not.toHaveBeenCalled();
  });

  it('ignores outgoing messages with no content', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user' },
      conversation: { id: 42 },
      content: '',
    }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('ignores outgoing messages with null content', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user' },
      conversation: { id: 42 },
      content: null,
    }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('ignores outgoing messages with no conversation.id', async () => {
    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user' },
      conversation: {},
      content: 'Agent reply',
    }), res);
    expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
  });

  it('does not forward to user when tenant not found', async () => {
    const conversation = {
      id: 'conv-1',
      tenant_id: 't-missing',
      platform: 'viber' as const,
      platform_user_id: 'user-1',
      platform_user_name: 'User',
      chatwoot_conversation_id: 42,
      is_handover: false,
      handover_until: null,
      pending_agent_response: true,
      agent_routed_at: new Date(),
      conversation_status: 'pending_human',
      created_at: new Date(),
      updated_at: new Date(),
    };

    mockTenantService.getByChatwootAccountId.mockResolvedValue(null);
    mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
    mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
    mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
    mockConversationService.setStatus.mockResolvedValue(undefined);
    mockTenantService.getById.mockResolvedValue(null);

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user', name: 'Agent' },
      account: { id: 99 },
      conversation: { id: 42 },
      content: 'Agent reply',
    }), res);

    expect(mockAgentTimeoutService.cancelTimeout).toHaveBeenCalledWith('conv-1');
    expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    expect(mockTelegramService.sendTextMessage).not.toHaveBeenCalled();
  });

  it('catches and logs errors without crashing', async () => {
    mockTenantService.getByChatwootAccountId.mockResolvedValue(null);
    mockConversationService.findByChatwootConversationId.mockRejectedValue(new Error('DB error'));

    const res = makeRes();
    await handleChatwootWebhook(makeReq({
      event: 'message_created',
      message_type: 'outgoing',
      sender: { type: 'user' },
      account: { id: 1 },
      conversation: { id: 42 },
      content: 'Agent reply',
    }), res);

    // Should not throw, just log the error
    expect(res.status).toHaveBeenCalledWith(200);
  });

  describe('conversation_resolved', () => {
    const resolvedTenant = { id: 't-1', chatwoot_account_id: 1 };

    it('sets status to closed on conversation_status_changed resolved (ai_active)', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'ai_active',
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(resolvedTenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 1 },
      }), res);

      expect(mockConversationService.findByChatwootConversationId).toHaveBeenCalledWith(42, 't-1');
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'closed');
      expect(mockConversationService.invalidateCache).toHaveBeenCalledWith('t-1', 'viber', 'user-1');
    });

    it('does nothing when resolved conversation not found', async () => {
      mockTenantService.getByChatwootAccountId.mockResolvedValue(null);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(null);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 999,
        account: { id: 99 },
      }), res);

      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
    });

    it('uses conversation.id as fallback when payload.id is missing', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(resolvedTenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        conversation: { id: 42 },
        account: { id: 1 },
        // no top-level id
      }), res);

      expect(mockConversationService.findByChatwootConversationId).toHaveBeenCalledWith(42, 't-1');
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'closed');
    });

    it('does nothing when resolved payload has no id at all', async () => {
      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        // no id, no conversation
      }), res);

      expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
    });

    it('ignores non-resolved status changes', async () => {
      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'open',
        id: 42,
      }), res);

      expect(mockConversationService.findByChatwootConversationId).not.toHaveBeenCalled();
    });

    it('closes conversation when status is human_active (agent already responded)', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'telegram' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'human_active',
        reopen_count: 0,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(resolvedTenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 1 },
      }), res);

      expect(mockChatwootService.reopenConversation).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'closed');
      expect(mockConversationService.invalidateCache).toHaveBeenCalledWith('t-1', 'telegram', 'user-1');
    });

    it('reopens conversation instead of closing when status is pending_human (first time)', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'pending_human',
        reopen_count: 0,
      };
      const tenant = {
        id: 't-1',
        chatwoot_api_token: 'token-123',
        chatwoot_account_id: 1,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(tenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockChatwootService.reopenConversation.mockResolvedValue(true);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 1 },
      }), res);

      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
      expect(mockChatwootService.reopenConversation).toHaveBeenCalled();
    });

    it('closes conversation when status is human_active regardless of reopen_count', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'human_active',
        reopen_count: 1,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(resolvedTenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 1 },
      }), res);

      expect(mockChatwootService.reopenConversation).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'closed');
      expect(mockConversationService.invalidateCache).toHaveBeenCalledWith('t-1', 'viber', 'user-1');
    });

    it('closes conversation when reopen limit reached (pending_human, reopen_count=1)', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'telegram' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'pending_human',
        reopen_count: 1,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(resolvedTenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 1 },
      }), res);

      expect(mockChatwootService.reopenConversation).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'closed');
    });

    it('skips reopen when tenant has no chatwoot_api_token', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'pending_human',
        reopen_count: 0,
      };
      const tenant = {
        id: 't-1',
        chatwoot_api_token: null,
        chatwoot_account_id: null,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(null);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockTenantService.getById.mockResolvedValue(tenant as any);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 99 },
      }), res);

      expect(mockChatwootService.reopenConversation).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
    });

    it('does not add internal note when reopenConversation fails (pending_human)', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'pending_human',
        reopen_count: 0,
      };
      const tenant = {
        id: 't-1',
        chatwoot_api_token: 'token-123',
        chatwoot_account_id: 1,
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(tenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockChatwootService.reopenConversation.mockResolvedValue(false);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        id: 42,
        account: { id: 1 },
      }), res);

      expect(mockChatwootService.reopenConversation).toHaveBeenCalled();
      expect(mockConversationService.incrementReopenCount).not.toHaveBeenCalled();
      expect(mockChatwootService.addInternalNote).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
    });

    it('closes conversation normally when status is closed', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        chatwoot_conversation_id: 42,
        conversation_status: 'closed',
      };

      mockTenantService.getByChatwootAccountId.mockResolvedValue(resolvedTenant as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'conversation_status_changed',
        status: 'resolved',
        account: { id: 1 },
        id: 42,
      }), res);

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'closed');
      expect(mockChatwootService.reopenConversation).not.toHaveBeenCalled();
    });
  });

  describe('tenant isolation', () => {
    it('scopes conversation lookup by tenant_id derived from account.id', async () => {
      const tenantA = { id: 't-A', slug: 'tenant-a', firm_name: 'Firm A', viber_auth_token: 'vtoken-a', telegram_bot_token: null };
      const tenantB = { id: 't-B', slug: 'tenant-b', firm_name: 'Firm B', viber_auth_token: null, telegram_bot_token: 'tg-token-b' };

      const conversationB = {
        id: 'conv-B',
        tenant_id: 't-B',
        platform: 'telegram' as const,
        platform_user_id: 'user-B',
        platform_user_name: 'User B',
        chatwoot_conversation_id: 1,
        is_handover: false,
        handover_until: null,
        pending_agent_response: true,
        agent_routed_at: new Date(),
        conversation_status: 'pending_human',
        created_at: new Date(),
        updated_at: new Date(),
      };

      // Account ID 2 belongs to tenant B
      mockTenantService.getByChatwootAccountId.mockResolvedValue(tenantB as any);
      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversationB as any);
      mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTelegramService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'message_created',
        message_type: 'outgoing',
        sender: { type: 'user', name: 'Agent' },
        account: { id: 2 },
        conversation: { id: 1 },
        content: 'Reply for tenant B',
      }), res);

      // Must look up tenant by Chatwoot account ID
      expect(mockTenantService.getByChatwootAccountId).toHaveBeenCalledWith(2);
      // Must scope conversation lookup to tenant B
      expect(mockConversationService.findByChatwootConversationId).toHaveBeenCalledWith(1, 't-B');
      // Must send to tenant B's Telegram user, not tenant A's Viber user
      expect(mockTelegramService.sendTextMessage).toHaveBeenCalledWith('tg-token-b', 'user-B', 'Reply for tenant B');
      expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    });

    it('falls back to unscoped lookup when account.id is missing from payload', async () => {
      const conversation = {
        id: 'conv-1',
        tenant_id: 't-1',
        platform: 'viber' as const,
        platform_user_id: 'user-1',
        platform_user_name: 'User',
        chatwoot_conversation_id: 42,
        is_handover: false,
        handover_until: null,
        pending_agent_response: true,
        agent_routed_at: new Date(),
        conversation_status: 'pending_human',
        created_at: new Date(),
        updated_at: new Date(),
      };

      const tenant = { id: 't-1', slug: 'test', firm_name: 'Test', viber_auth_token: 'vtoken', telegram_bot_token: null };

      mockConversationService.findByChatwootConversationId.mockResolvedValue(conversation as any);
      mockAgentTimeoutService.cancelTimeout.mockResolvedValue(undefined);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      const res = makeRes();
      await handleChatwootWebhook(makeReq({
        event: 'message_created',
        message_type: 'outgoing',
        sender: { type: 'user', name: 'Agent' },
        // no account field
        conversation: { id: 42 },
        content: 'Agent reply',
      }), res);

      // Should NOT call getByChatwootAccountId
      expect(mockTenantService.getByChatwootAccountId).not.toHaveBeenCalled();
      // Should fall back to unscoped lookup (tenantId = undefined)
      expect(mockConversationService.findByChatwootConversationId).toHaveBeenCalledWith(42, undefined);
      // Should still work by loading tenant via getById
      expect(mockTenantService.getById).toHaveBeenCalledWith('t-1');
      expect(mockViberService.sendTextMessage).toHaveBeenCalled();
    });
  });
});
