import { agentTimeoutService } from '../agent-timeout.service';
import { conversationService } from '../../conversation/conversation.service';
import { aiService } from '../../ai/ai.service';
import { viberService } from '../../webhook/viber.service';
import { telegramService } from '../../webhook/telegram.service';
import { whatsappService } from '../../webhook/whatsapp.service';
import { webChatService } from '../../web-chat/web-chat.service';
import { chatwootService } from '../../chatwoot/chatwoot.service';
import { tenantService } from '../../tenant/tenant.service';
import { aiCreditsService } from '../../ai-credits/ai-credits.service';

jest.mock('../agent-timeout.service');
jest.mock('../../conversation/conversation.service');
jest.mock('../../ai/ai.service');
jest.mock('../../webhook/viber.service');
jest.mock('../../webhook/telegram.service');
jest.mock('../../webhook/whatsapp.service', () => ({
  whatsappService: { sendTextMessage: jest.fn() },
}));
jest.mock('../../web-chat/web-chat.service');
jest.mock('../../chatwoot/chatwoot.service');
jest.mock('../../tenant/tenant.service');
jest.mock('../../ai-credits/ai-credits.service');

// Mock ioredis constructor
const mockConfig = jest.fn().mockResolvedValue('OK');
const mockSubscribe = jest.fn().mockResolvedValue(undefined);
const mockOn = jest.fn();
const mockDisconnect = jest.fn();

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    config: mockConfig,
    subscribe: mockSubscribe,
    on: mockOn,
    disconnect: mockDisconnect,
  }));
});

const mockAgentTimeout = agentTimeoutService as jest.Mocked<typeof agentTimeoutService>;
const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;
const mockAiService = aiService as jest.Mocked<typeof aiService>;
const mockViberService = viberService as jest.Mocked<typeof viberService>;
const mockTelegramService = telegramService as jest.Mocked<typeof telegramService>;
const mockWhatsAppService = whatsappService as jest.Mocked<typeof whatsappService>;
const mockWebChatService = webChatService as jest.Mocked<typeof webChatService>;
const mockChatwootService = chatwootService as jest.Mocked<typeof chatwootService>;
const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;
const mockAiCredits = aiCreditsService as jest.Mocked<typeof aiCreditsService>;

// Import after mocks
import { startAgentTimeoutListener, stopAgentTimeoutListener } from '../agent-timeout.listener';

describe('agent-timeout.listener', () => {
  let messageHandler: (channel: string, key: string) => Promise<void>;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockOn.mockImplementation((event: string, handler: any) => {
      if (event === 'message') {
        messageHandler = handler;
      }
    });
    // Default: credits always allowed
    mockAiCredits.checkCredits.mockResolvedValue({ allowed: true });
    mockAiCredits.deductCredits.mockResolvedValue(true);

    await startAgentTimeoutListener();
  });

  afterEach(() => {
    stopAgentTimeoutListener();
  });

  describe('startAgentTimeoutListener', () => {
    it('configures Redis keyspace notifications', async () => {
      expect(mockConfig).toHaveBeenCalledWith('SET', 'notify-keyspace-events', 'Ex');
    });

    it('subscribes to expired key events', async () => {
      expect(mockSubscribe).toHaveBeenCalledWith('__keyevent@0__:expired');
    });

    it('registers message and error handlers', async () => {
      expect(mockOn).toHaveBeenCalledWith('message', expect.any(Function));
      expect(mockOn).toHaveBeenCalledWith('error', expect.any(Function));
    });
  });

  describe('stopAgentTimeoutListener', () => {
    it('disconnects subscriber', () => {
      stopAgentTimeoutListener();
      expect(mockDisconnect).toHaveBeenCalled();
    });

    it('handles stop when not started (no-op)', () => {
      stopAgentTimeoutListener(); // first stop
      mockDisconnect.mockClear();
      stopAgentTimeoutListener(); // second stop — subscriber is null
      expect(mockDisconnect).not.toHaveBeenCalled();
    });
  });

  describe('message handler — key filtering', () => {
    it('ignores non-agent_timeout keys', async () => {
      await messageHandler('__keyevent@0__:expired', 'some_other_key:123');
      expect(mockAgentTimeout.getTimeoutData).not.toHaveBeenCalled();
    });

    it('ignores agent_timeout:data: keys', async () => {
      await messageHandler('__keyevent@0__:expired', 'agent_timeout:data:conv-1');
      expect(mockAgentTimeout.getTimeoutData).not.toHaveBeenCalled();
    });

    it('processes agent_timeout:{conversationId} keys', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(null);
      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');
      expect(mockAgentTimeout.getTimeoutData).toHaveBeenCalledWith('conv-1');
    });
  });

  describe('handleTimeoutExpiry', () => {
    const timeoutData = {
      conversationId: 'conv-1',
      tenantId: 't-1',
      platform: 'viber' as const,
      platformUserId: 'user-1',
      userMessage: 'Trebam pomoć',
    };

    const tenant = {
      id: 't-1',
      slug: 'test',
      firm_name: 'Test Firm',
      viber_auth_token: 'vtoken',
      telegram_bot_token: null as string | null,
      chatwoot_api_token: null as string | null,
      chatwoot_account_id: null as number | null,
      chatwoot_inbox_id: null,
    };

    it('skips when timeout data not found', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(null);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockConversationService.clearPendingAgent).not.toHaveBeenCalled();
      expect(mockTenantService.getById).not.toHaveBeenCalled();
    });

    it('skips when tenant not found', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(null);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockConversationService.clearPendingAgent).toHaveBeenCalledWith('conv-1');
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'ai_active');
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });

    it('sets status to ai_active and invalidates cache on timeout', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'ai_active');
      expect(mockConversationService.invalidateCache).toHaveBeenCalledWith('t-1', 'viber', 'user-1');
    });

    it('full AI fallback flow for Viber: clears pending, generates AI, sends Viber, saves message', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI fallback odgovor', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockConversationService.clearPendingAgent).toHaveBeenCalledWith('conv-1');
      expect(mockAiService.generateResponse).toHaveBeenCalledWith(
        tenant,
        [],
        'Trebam pomoć'
      );
      expect(mockViberService.sendTextMessage).toHaveBeenCalledWith({
        authToken: 'vtoken',
        receiverId: 'user-1',
        text: 'AI fallback odgovor',
        senderName: 'Test Firm',
      });
      expect(mockConversationService.addMessage).toHaveBeenCalledWith(
        'conv-1', 'assistant', 'AI fallback odgovor'
      );
    });

    it('full AI fallback flow for Telegram: sends via Telegram service', async () => {
      const telegramTimeoutData = {
        ...timeoutData,
        platform: 'telegram' as const,
        platformUserId: '789',
      };
      const telegramTenant = {
        ...tenant,
        telegram_bot_token: 'tg-token',
      };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(telegramTimeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(telegramTenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'TG AI fallback', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockTelegramService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockTelegramService.sendTextMessage).toHaveBeenCalledWith(
        'tg-token', '789', 'TG AI fallback'
      );
      expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
    });

    it('full AI fallback flow for Web: sends via webChatService', async () => {
      const webTimeoutData = {
        ...timeoutData,
        platform: 'web' as const,
        platformUserId: 'session-xyz',
      };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(webTimeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'Web AI fallback', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockWebChatService.sendMessage.mockReturnValue(true);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockWebChatService.sendMessage).toHaveBeenCalledWith(
        tenant.id, 'session-xyz', 'Web AI fallback', 'bot'
      );
      expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
      expect(mockTelegramService.sendTextMessage).not.toHaveBeenCalled();
    });

    it('full AI fallback flow for WhatsApp: sends via whatsappService', async () => {
      const whatsappTimeoutData = {
        ...timeoutData,
        platform: 'whatsapp' as const,
        platformUserId: '381601234567',
      };
      const whatsappTenant = {
        ...tenant,
        whatsapp_access_token: 'wa-token',
        whatsapp_phone_number_id: '123456789',
      };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(whatsappTimeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(whatsappTenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'WA AI fallback', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockWhatsAppService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockWhatsAppService.sendTextMessage).toHaveBeenCalledWith(
        'wa-token', '123456789', '381601234567', 'WA AI fallback'
      );
      expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
      expect(mockTelegramService.sendTextMessage).not.toHaveBeenCalled();
    });

    it('sends fallback over WhatsApp when credit limit reached on timeout', async () => {
      const whatsappTimeoutData = {
        ...timeoutData,
        platform: 'whatsapp' as const,
        platformUserId: '381601234567',
      };
      const whatsappTenant = {
        ...tenant,
        whatsapp_access_token: 'wa-token',
        whatsapp_phone_number_id: '123456789',
      };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(whatsappTimeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(whatsappTenant as any);
      mockWhatsAppService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Limit dostignut' });

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
      expect(mockWhatsAppService.sendTextMessage).toHaveBeenCalledWith(
        'wa-token', '123456789', '381601234567', 'Limit dostignut'
      );
      expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
    });

    it('sets human_active when AI escalates after timeout', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Prosleđujem vam...',
        shouldEscalate: true,
        escalationReason: 'Complex issue',
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      // First call is ai_active (on timeout), second is human_active (on escalation)
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'ai_active');
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
    });

    it('logs AI response to Chatwoot when available', async () => {
      const tenantWithChatwoot = {
        ...tenant,
        chatwoot_api_token: 'cw-token',
        chatwoot_account_id: 1,
      };
      const conv = {
        id: 'conv-1',
        chatwoot_conversation_id: 42,
      };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenantWithChatwoot as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith({
        chatwootApiToken: 'cw-token',
        chatwootAccountId: 1,
        conversationId: 42,
        content: '[AI Bot - agent timeout] AI reply',
        messageType: 'outgoing',
      });
    });

    it('does not log to Chatwoot when tenant has no chatwoot_api_token', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockChatwootService.sendMessage).not.toHaveBeenCalled();
      expect(mockConversationService.getOrCreate).not.toHaveBeenCalled();
    });

    it('skips Chatwoot log when conversation has no chatwoot_conversation_id', async () => {
      const tenantWithChatwoot = {
        ...tenant,
        chatwoot_api_token: 'cw-token',
        chatwoot_account_id: 1,
      };
      const convNoChatwoot = { id: 'conv-1', chatwoot_conversation_id: null };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenantWithChatwoot as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getOrCreate.mockResolvedValue(convNoChatwoot as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockConversationService.getOrCreate).toHaveBeenCalled();
      expect(mockChatwootService.sendMessage).not.toHaveBeenCalled();
    });

    it('catches errors in handleTimeoutExpiry without crashing', async () => {
      mockAgentTimeout.getTimeoutData.mockRejectedValue(new Error('Redis down'));

      await expect(
        messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1')
      ).resolves.not.toThrow();
    });

    it('sends fallback when credit limit reached on timeout', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Limit dostignut' });

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
      expect(mockViberService.sendTextMessage).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Limit dostignut' })
      );
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
    });

    it('deducts credits after AI fallback on timeout', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'AI reply',
        shouldEscalate: false,
        usedDatabaseSearch: true,
        tokenUsage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockAiCredits.deductCredits).toHaveBeenCalledWith(
        't-1', 'conv-1', 'database_search',
        { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
        'gpt-4o-mini'
      );
    });

    it('sends fallback over Telegram when credit limit reached on timeout', async () => {
      const telegramTimeoutData = {
        ...timeoutData,
        platform: 'telegram' as const,
        platformUserId: '789',
      };
      const telegramTenant = {
        ...tenant,
        telegram_bot_token: 'tg-token',
      };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(telegramTimeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(telegramTenant as any);
      mockTelegramService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Limit dostignut' });

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
      expect(mockTelegramService.sendTextMessage).toHaveBeenCalledWith(
        'tg-token', '789', 'Limit dostignut'
      );
      expect(mockViberService.sendTextMessage).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
    });

    it('deducts text_response credits when AI did not use search on timeout', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'AI reply',
        shouldEscalate: false,
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 50, completionTokens: 25, totalTokens: 75 },
      });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockAiCredits.deductCredits).toHaveBeenCalledWith(
        't-1', 'conv-1', 'text_response',
        { promptTokens: 50, completionTokens: 25, totalTokens: 75 },
        'gpt-4o-mini'
      );
    });

    it('uses tenant openai_model for credit deduction on timeout', async () => {
      const tenantWithModel = { ...tenant, openai_model: 'gpt-4o' };

      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenantWithModel as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'AI reply',
        shouldEscalate: false,
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
      });
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockAiCredits.deductCredits).toHaveBeenCalledWith(
        't-1', 'conv-1', 'text_response',
        expect.any(Object),
        'gpt-4o'
      );
    });

    it('uses default fallback message when no reason in credit check', async () => {
      mockAgentTimeout.getTimeoutData.mockResolvedValue(timeoutData);
      mockConversationService.clearPendingAgent.mockResolvedValue(undefined);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.invalidateCache.mockResolvedValue(undefined);
      mockTenantService.getById.mockResolvedValue(tenant as any);
      mockViberService.sendTextMessage.mockResolvedValue(undefined);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false });

      await messageHandler('__keyevent@0__:expired', 'agent_timeout:conv-1');

      expect(mockViberService.sendTextMessage).toHaveBeenCalledWith(
        expect.objectContaining({ text: expect.stringContaining('prosleđena našem timu') })
      );
    });
  });
});
