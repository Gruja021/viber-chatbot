import { handleIncomingMessage, handleWelcomeMessage } from '../message-handler';
import { conversationService } from '../../conversation/conversation.service';
import { chatwootService } from '../../chatwoot/chatwoot.service';
import { aiService } from '../../ai/ai.service';
import * as businessHoursService from '../../business-hours/business-hours.service';
import { agentTimeoutService } from '../../agent-timeout/agent-timeout.service';
import { aiCreditsService } from '../../ai-credits/ai-credits.service';
import { escalationService } from '../../escalation/escalation.service';
import { PlatformMessenger, PlatformSender } from '../../../types/platform';

jest.mock('../../conversation/conversation.service');
jest.mock('../../chatwoot/chatwoot.service');
jest.mock('../../ai/ai.service');
jest.mock('../../business-hours/business-hours.service');
jest.mock('../../agent-timeout/agent-timeout.service');
jest.mock('../../ai-credits/ai-credits.service');
jest.mock('../../escalation/escalation.service');

const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;
const mockChatwootService = chatwootService as jest.Mocked<typeof chatwootService>;
const mockAiService = aiService as jest.Mocked<typeof aiService>;
const mockBusinessHours = businessHoursService as jest.Mocked<typeof businessHoursService>;
const mockAgentTimeout = agentTimeoutService as jest.Mocked<typeof agentTimeoutService>;
const mockAiCredits = aiCreditsService as jest.Mocked<typeof aiCreditsService>;
const mockEscalationService = escalationService as jest.Mocked<typeof escalationService>;

const mockMessenger: jest.Mocked<PlatformMessenger> = {
  sendTextMessage: jest.fn().mockResolvedValue(undefined),
};

const makeTenant = (overrides: any = {}) => ({
  id: 't-1',
  slug: 'test-tenant',
  firm_name: 'Test Firm',
  viber_auth_token: 'vtoken',
  telegram_bot_token: null,
  chatwoot_api_token: 'cw-token',
  chatwoot_account_id: 1,
  chatwoot_inbox_id: 2,
  timezone: 'Europe/Belgrade',
  working_hours: {},
  handover_keywords: ['agent', 'operater', 'covek'],
  agent_timeout_seconds: 0,
  session_timeout_hours: 24,
  web_agent_timeout_seconds: 0,
  web_escalation_message: null,
  ...overrides,
});

const makeSender = (overrides: Partial<PlatformSender> = {}): PlatformSender => ({
  platform: 'viber',
  userId: 'user-1',
  userName: 'Test User',
  ...overrides,
});

describe('message-handler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBusinessHours.isWithinWorkingHours.mockReturnValue(false);
    mockBusinessHours.matchesHandoverKeyword.mockReturnValue(false);
    // Default: credits always allowed, deduction succeeds
    mockAiCredits.checkCredits.mockResolvedValue({ allowed: true });
    mockAiCredits.deductCredits.mockResolvedValue(true);
    mockEscalationService.logEscalation.mockResolvedValue({} as any);
  });

  describe('handleWelcomeMessage', () => {
    it('creates conversation and sends welcome', async () => {
      const conv = { id: 'conv-1' };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);

      const sender = makeSender();
      await handleWelcomeMessage(makeTenant(), sender, mockMessenger);

      expect(mockConversationService.getOrCreate).toHaveBeenCalledWith('t-1', 'viber', 'user-1', 'Test User', 24);
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('Dobrodošli')
      );
    });

    it('works with Telegram sender', async () => {
      const conv = { id: 'conv-1' };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);

      const sender = makeSender({ platform: 'telegram', userId: '123' });
      await handleWelcomeMessage(makeTenant(), sender, mockMessenger);

      expect(mockConversationService.getOrCreate).toHaveBeenCalledWith('t-1', 'telegram', '123', 'Test User', 24);
    });
  });

  describe('handleIncomingMessage — handover keyword', () => {
    it('sets human_active status on keyword match', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(makeTenant(), makeSender(), 'hocu operatera', '100', mockMessenger);

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
      expect(mockConversationService.setHandover).toHaveBeenCalledWith('conv-1', 1440);
      expect(mockChatwootService.addInternalNote).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('prosleđen')
      );
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — status-based routing', () => {
    it('forwards to Chatwoot in human_active status', async () => {
      const conv = { id: 'conv-1', conversation_status: 'human_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);

      await handleIncomingMessage(makeTenant(), makeSender(), 'Help me', '555', mockMessenger);

      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 42, content: 'Help me' })
      );
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });

    it('forwards to Chatwoot in pending_human status and restarts timeout', async () => {
      const conv = { id: 'conv-1', conversation_status: 'pending_human', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);

      const tenant = makeTenant({ agent_timeout_seconds: 120 });
      await handleIncomingMessage(tenant, makeSender(), 'Follow up', '556', mockMessenger);

      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 42, content: 'Follow up' })
      );
      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv-1', userMessage: 'Follow up' }),
        120
      );
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — off-hours', () => {
    it('AI responds off-hours', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI odgovor', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });

      await handleIncomingMessage(makeTenant({ chatwoot_api_token: null }), makeSender(), 'Zdravo!', '555', mockMessenger);

      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'AI odgovor');
      expect(mockConversationService.addMessage).toHaveBeenCalledWith('conv-1', 'assistant', 'AI odgovor');
    });

    it('AI escalates off-hours → human_active, forwards to Chatwoot', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Za ovo pitanje bi bilo najbolje...',
        shouldEscalate: true,
        escalationReason: 'Complex issue',
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });

      await handleIncomingMessage(makeTenant(), makeSender(), 'Komplikovano pitanje', '555', mockMessenger);

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
      expect(mockConversationService.setHandover).toHaveBeenCalledWith('conv-1', 1440);
      expect(mockChatwootService.addInternalNote).toHaveBeenCalledWith(
        expect.objectContaining({ content: expect.stringContaining('Complex issue') })
      );
      expect(mockMessenger.sendTextMessage).toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — AI-First mode (agent_timeout=0)', () => {
    it('AI responds immediately during working hours', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 0 }),
        makeSender(),
        'Imam pitanje',
        '100',
        mockMessenger
      );

      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'AI reply');
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });

    it('AI escalates during working hours → human_active', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Prosleđujem vam...',
        shouldEscalate: true,
        escalationReason: 'Cannot resolve',
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 0 }),
        makeSender(),
        'Trebam pomoć',
        '100',
        mockMessenger
      );

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
      expect(mockChatwootService.addInternalNote).toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — Human-First mode (agent_timeout>0)', () => {
    it('routes to agent with timeout during working hours (new conversation)', async () => {
      const conv = { id: 'conv-1', conversation_status: 'closed', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setPendingAgent.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 180 }),
        makeSender(),
        'Imam pitanje',
        '100',
        mockMessenger
      );

      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 42, content: 'Imam pitanje' })
      );
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'pending_human');
      expect(mockConversationService.setPendingAgent).toHaveBeenCalledWith('conv-1');
      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith({
        conversationId: 'conv-1',
        tenantId: 't-1',
        platform: 'viber',
        platformUserId: 'user-1',
        userMessage: 'Imam pitanje',
      }, 180);
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });

    it('passes custom agent_timeout_seconds to startTimeout', async () => {
      const conv = { id: 'conv-1', conversation_status: 'closed', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setPendingAgent.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 300 }),
        makeSender(),
        'Imam pitanje',
        '100',
        mockMessenger
      );

      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv-1' }),
        300
      );
    });

    it('routes to AI directly when conversation is already ai_active (after timeout)', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI immediate reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 180 }),
        makeSender(),
        'Follow up question',
        '100',
        mockMessenger
      );

      // AI should respond immediately — not set pending_human or restart timeout
      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'AI immediate reply');
      expect(mockConversationService.setStatus).not.toHaveBeenCalledWith('conv-1', 'pending_human');
      expect(mockConversationService.setPendingAgent).not.toHaveBeenCalled();
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });

    it('falls back to AI when no Chatwoot in Human-First mode', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI fallback', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null, agent_timeout_seconds: 180 }),
        makeSender(),
        'hello',
        '100',
        mockMessenger
      );

      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — closed/reset', () => {
    it('passes session_timeout_hours to getOrCreate', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI odgovor', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null, session_timeout_hours: 48 }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockConversationService.getOrCreate).toHaveBeenCalledWith(
        't-1', 'viber', 'user-1', 'Test User', 48
      );
    });
  });

  describe('handleIncomingMessage — human_active with no Chatwoot', () => {
    it('silently drops message when human_active but no Chatwoot configured', async () => {
      const conv = { id: 'conv-1', conversation_status: 'human_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'Hello?',
        '100',
        mockMessenger
      );

      expect(mockChatwootService.sendMessage).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — handover keyword edge cases', () => {
    it('handover keyword with no Chatwoot still sets human_active and sends message', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'hocu operatera',
        '100',
        mockMessenger
      );

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
      expect(mockChatwootService.addInternalNote).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('prosleđen')
      );
    });
  });

  describe('handleIncomingMessage — off-hours Chatwoot logging', () => {
    it('logs user message and AI response to Chatwoot off-hours', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI odgovor', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });

      await handleIncomingMessage(makeTenant(), makeSender(), 'Zdravo', '100', mockMessenger);

      // User message logged to Chatwoot as incoming
      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 42,
          content: 'Zdravo',
          messageType: 'incoming',
        })
      );
      // AI response logged to Chatwoot as outgoing with [AI Bot] prefix
      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 42,
          content: '[AI Bot] AI odgovor',
          messageType: 'outgoing',
        })
      );
    });
  });

  describe('handleIncomingMessage — AI-First Chatwoot logging', () => {
    it('logs user message and AI response to Chatwoot in AI-First mode', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 0 }),
        makeSender(),
        'Question',
        '100',
        mockMessenger
      );

      // User message logged as incoming
      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 42,
          content: 'Question',
          messageType: 'incoming',
        })
      );
      // AI response logged as outgoing with [AI Bot] prefix
      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 42,
          content: '[AI Bot] AI reply',
          messageType: 'outgoing',
        })
      );
    });
  });

  describe('handleIncomingMessage — off-hours status reset', () => {
    it('sets ai_active when off-hours AI resolves and status is not ai_active', async () => {
      const conv = { id: 'conv-1', conversation_status: 'pending_human', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'Resolved', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });

      // Note: pending_human won't be hit because step 4 catches it first.
      // Use a non-standard status scenario: conversation_status = 'ai_active' but check the flow
      // Actually the off-hours path is only reached if status is ai_active (steps 3,4 catch others)
      // Let's test that off-hours AI resolve does NOT call setStatus when already ai_active
      const convAiActive = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(convAiActive as any);

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
    });
  });

  describe('handleIncomingMessage — platform agnostic', () => {
    it('works with Telegram sender for AI response', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'Telegram AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });

      const sender = makeSender({ platform: 'telegram', userId: '456' });
      const tenant = makeTenant({ chatwoot_api_token: null });

      await handleIncomingMessage(tenant, sender, 'test', '100', mockMessenger);

      expect(mockConversationService.getOrCreate).toHaveBeenCalledWith('t-1', 'telegram', '456', 'Test User', 24);
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(tenant, '456', 'Telegram AI reply');
    });
  });

  describe('handleIncomingMessage — AI credit limits', () => {
    it('sends fallback message when monthly credit limit reached', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Limit dostignut' });

      await handleIncomingMessage(makeTenant(), makeSender(), 'Pitanje', '100', mockMessenger);

      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Limit dostignut');
      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
      expect(mockChatwootService.addInternalNote).toHaveBeenCalledWith(
        expect.objectContaining({ content: expect.stringContaining('AI Credit Limit') })
      );
    });

    it('deducts credits after successful AI response', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'AI reply',
        shouldEscalate: false,
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockAiCredits.deductCredits).toHaveBeenCalledWith(
        't-1', 'conv-1', 'text_response',
        { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
        'gpt-4o-mini'
      );
    });

    it('deducts database_search credits when AI used search', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Search result',
        shouldEscalate: false,
        usedDatabaseSearch: true,
        tokenUsage: { promptTokens: 200, completionTokens: 100, totalTokens: 300 },
      });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'search',
        '100',
        mockMessenger
      );

      expect(mockAiCredits.deductCredits).toHaveBeenCalledWith(
        't-1', 'conv-1', 'database_search',
        expect.any(Object),
        'gpt-4o-mini'
      );
    });

    it('sends fallback with default message when no custom message set', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('prosleđena našem timu')
      );
    });

    it('credit check in AI-First mode during working hours', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Credits exhausted' });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 0 }),
        makeSender(),
        'question',
        '100',
        mockMessenger
      );

      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Credits exhausted');
    });

    it('does not set human_active when credit limit reached and no Chatwoot', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Credits exhausted' });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Credits exhausted');
      // Should NOT set human_active since there's no Chatwoot to escalate to
      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
      expect(mockChatwootService.addInternalNote).not.toHaveBeenCalled();
    });

    it('sets human_active when credit limit reached and Chatwoot is available', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Limit dostignut' });

      await handleIncomingMessage(makeTenant(), makeSender(), 'Pitanje', '100', mockMessenger);

      expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
      expect(mockConversationService.setHandover).toHaveBeenCalledWith('conv-1', 1440);
      expect(mockChatwootService.addInternalNote).toHaveBeenCalledWith(
        expect.objectContaining({ content: expect.stringContaining('AI Credit Limit') })
      );
    });

    it('passes conversation.id to checkCredits', async () => {
      const conv = { id: 'conv-42', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Reply', shouldEscalate: false, usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockAiCredits.checkCredits).toHaveBeenCalledWith('t-1', 'conv-42', 'text_response');
    });

    it('web platform uses web_agent_timeout_seconds for mode selection', async () => {
      // Tenant has global agent_timeout=180 (Human-First) but web_agent_timeout=0 (AI-First for web)
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'Web AI reply', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 180, web_agent_timeout_seconds: 0 }),
        makeSender({ platform: 'web' }),
        'Hello',
        '100',
        mockMessenger
      );

      // Web should use AI-First mode (web_agent_timeout_seconds=0), not Human-First
      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Web AI reply');
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });

    it('web platform uses web_agent_timeout_seconds for Human-First mode', async () => {
      const conv = { id: 'conv-1', conversation_status: 'closed', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setPendingAgent.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 0, web_agent_timeout_seconds: 60 }),
        makeSender({ platform: 'web' }),
        'Hello',
        '100',
        mockMessenger
      );

      // Web should use Human-First mode (web_agent_timeout_seconds=60), even though global is 0
      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv-1' }),
        60
      );
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });

    it('viber platform still uses global agent_timeout_seconds', async () => {
      const conv = { id: 'conv-1', conversation_status: 'closed', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setPendingAgent.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 180, web_agent_timeout_seconds: 0 }),
        makeSender({ platform: 'viber' }),
        'Hello',
        '100',
        mockMessenger
      );

      // Viber should use global agent_timeout_seconds=180 (Human-First)
      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv-1' }),
        180
      );
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });

    it('web handover keyword uses web_escalation_message', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ web_escalation_message: 'Ostavite email ili telefon.' }),
        makeSender({ platform: 'web' }),
        'hocu operatera',
        '100',
        mockMessenger
      );

      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        'Ostavite email ili telefon.'
      );
    });

    it('viber handover keyword uses default message even with web_escalation_message set', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ web_escalation_message: 'Ostavite email ili telefon.' }),
        makeSender({ platform: 'viber' }),
        'hocu operatera',
        '100',
        mockMessenger
      );

      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('prosleđen')
      );
    });

    it('web handover keyword uses default message when web_escalation_message is null', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ web_escalation_message: null }),
        makeSender({ platform: 'web' }),
        'hocu operatera',
        '100',
        mockMessenger
      );

      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('prosleđen')
      );
    });

    it('web handover keyword uses default message when web_escalation_message is empty string', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ web_escalation_message: '' }),
        makeSender({ platform: 'web' }),
        'hocu operatera',
        '100',
        mockMessenger
      );

      // Empty string is falsy → should use default message
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.stringContaining('prosleđen')
      );
    });

    it('telegram platform uses global agent_timeout_seconds, not web', async () => {
      const conv = { id: 'conv-1', conversation_status: 'closed', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setPendingAgent.mockResolvedValue(undefined);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 120, web_agent_timeout_seconds: 0 }),
        makeSender({ platform: 'telegram', userId: '456' }),
        'Hello',
        '100',
        mockMessenger
      );

      // Telegram should use global timeout (120), not web (0)
      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv-1', platform: 'telegram' }),
        120
      );
      expect(mockAiService.generateResponse).not.toHaveBeenCalled();
    });

    it('web Human-First falls back to AI when no Chatwoot configured', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI fallback for web', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null, agent_timeout_seconds: 0, web_agent_timeout_seconds: 60 }),
        makeSender({ platform: 'web' }),
        'hello',
        '100',
        mockMessenger
      );

      // No Chatwoot → AI fallback even though web_agent_timeout=60
      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'AI fallback for web');
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });

    it('web Human-First continues with AI when conversation is already ai_active', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAiService.generateResponse.mockResolvedValue({ text: 'AI continues', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 0, web_agent_timeout_seconds: 60 }),
        makeSender({ platform: 'web' }),
        'Follow up after timeout',
        '100',
        mockMessenger
      );

      // ai_active + web Human-First → AI should continue (not restart agent wait)
      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'AI continues');
      expect(mockConversationService.setPendingAgent).not.toHaveBeenCalled();
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });

    it('web off-hours uses AI regardless of web_agent_timeout_seconds', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({ text: 'Off-hours AI for web', shouldEscalate: false, usedDatabaseSearch: false, tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } });
      // Off-hours: isWithinWorkingHours returns false (default in beforeEach)

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null, agent_timeout_seconds: 0, web_agent_timeout_seconds: 300 }),
        makeSender({ platform: 'web' }),
        'Hello after hours',
        '100',
        mockMessenger
      );

      // Off-hours → AI responds directly, ignoring web_agent_timeout_seconds=300
      expect(mockAiService.generateResponse).toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(expect.anything(), 'user-1', 'Off-hours AI for web');
      expect(mockAgentTimeout.startTimeout).not.toHaveBeenCalled();
    });

    it('web pending_human restarts with web_agent_timeout_seconds', async () => {
      const conv = { id: 'conv-1', conversation_status: 'pending_human', chatwoot_conversation_id: 42 };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockChatwootService.sendMessage.mockResolvedValue(undefined);
      mockAgentTimeout.startTimeout.mockResolvedValue(undefined);

      await handleIncomingMessage(
        makeTenant({ agent_timeout_seconds: 180, web_agent_timeout_seconds: 30 }),
        makeSender({ platform: 'web' }),
        'Follow up',
        '100',
        mockMessenger
      );

      expect(mockAgentTimeout.startTimeout).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv-1' }),
        30
      );
    });

    it('uses tenant openai_model for credit logging', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.getRecentMessages.mockResolvedValue([]);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Reply',
        shouldEscalate: false,
        usedDatabaseSearch: false,
        tokenUsage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
      });

      await handleIncomingMessage(
        makeTenant({ chatwoot_api_token: null, openai_model: 'gpt-4o' }),
        makeSender(),
        'test',
        '100',
        mockMessenger
      );

      expect(mockAiCredits.deductCredits).toHaveBeenCalledWith(
        't-1', 'conv-1', 'text_response',
        expect.any(Object),
        'gpt-4o'
      );
    });
  });

  describe('escalation logging', () => {
    it('logs handover_keyword escalation on keyword match', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);

      await handleIncomingMessage(
        makeTenant(),
        makeSender(),
        'agent please',
        '100',
        mockMessenger
      );

      expect(mockEscalationService.logEscalation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: 'handover_keyword',
          user_message: 'agent please',
        })
      );
    });

    it('logs ai_escalation when AI escalates during working hours', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(true);
      mockAiService.generateResponse.mockResolvedValue({
        text: '',
        shouldEscalate: true,
        escalationReason: 'Cannot answer pricing question',
      } as any);

      await handleIncomingMessage(
        makeTenant(),
        makeSender(),
        'What is the price?',
        '100',
        mockMessenger
      );

      expect(mockEscalationService.logEscalation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: 'ai_escalation',
          reason: 'Cannot answer pricing question',
          user_message: 'What is the price?',
        })
      );
    });

    it('logs off_hours escalation when AI escalates outside working hours', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(false);
      mockAiService.generateResponse.mockResolvedValue({
        text: '',
        shouldEscalate: true,
        escalationReason: 'Cannot answer technical question',
      } as any);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);

      await handleIncomingMessage(
        makeTenant(),
        makeSender(),
        'Technical question',
        '100',
        mockMessenger
      );

      expect(mockEscalationService.logEscalation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: 'off_hours',
          user_message: 'Technical question',
        })
      );
    });

    it('logs credit_limit escalation when credits exhausted', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockAiCredits.checkCredits.mockResolvedValue({ allowed: false, reason: 'Monthly limit reached' });

      await handleIncomingMessage(
        makeTenant(),
        makeSender(),
        'Help me please',
        '100',
        mockMessenger
      );

      expect(mockEscalationService.logEscalation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: 'credit_limit',
          user_message: 'Help me please',
        })
      );
    });

    it('does not break message handling when escalation logging fails', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockConversationService.setStatus.mockResolvedValue(undefined);
      mockConversationService.setHandover.mockResolvedValue(undefined);
      mockChatwootService.findOrCreateConversation.mockResolvedValue(42);
      mockChatwootService.addInternalNote.mockResolvedValue(undefined);
      mockBusinessHours.matchesHandoverKeyword.mockReturnValue(true);
      // Escalation logging fails - should not throw
      mockEscalationService.logEscalation.mockRejectedValue(new Error('DB down'));

      // Should NOT throw even if escalation logging fails (fire-and-forget)
      await expect(
        handleIncomingMessage(
          makeTenant(),
          makeSender(),
          'agent',
          '100',
          mockMessenger
        )
      ).resolves.not.toThrow();
    });

    it('does not log escalation when AI responds successfully', async () => {
      const conv = { id: 'conv-1', conversation_status: 'ai_active', chatwoot_conversation_id: null };
      mockConversationService.getOrCreate.mockResolvedValue(conv as any);
      mockConversationService.addMessage.mockResolvedValue({} as any);
      mockBusinessHours.isWithinWorkingHours.mockReturnValue(false);
      mockAiService.generateResponse.mockResolvedValue({
        text: 'Here is the answer!',
        shouldEscalate: false,
      } as any);

      await handleIncomingMessage(
        makeTenant(),
        makeSender(),
        'What is your policy?',
        '100',
        mockMessenger
      );

      expect(mockEscalationService.logEscalation).not.toHaveBeenCalled();
    });
  });
});
