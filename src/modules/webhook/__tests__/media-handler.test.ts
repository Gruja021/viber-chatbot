import { handleMediaMessage, buildMediaDescription } from '../media-handler';
import { conversationService } from '../../conversation/conversation.service';
import { chatwootService } from '../../chatwoot/chatwoot.service';
import { escalationService } from '../../escalation/escalation.service';
import * as messageHandler from '../message-handler';
import { MediaInfo } from '../../../types/media';
import { PlatformSender, PlatformMessenger } from '../../../types/platform';

jest.mock('../../conversation/conversation.service');
jest.mock('../../chatwoot/chatwoot.service');
jest.mock('../../escalation/escalation.service');
jest.mock('../message-handler', () => ({
  ...jest.requireActual('../message-handler'),
  ensureChatwootConversation: jest.fn(),
}));

const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;
const mockChatwootService = chatwootService as jest.Mocked<typeof chatwootService>;
const mockEscalationService = escalationService as jest.Mocked<typeof escalationService>;
const mockEnsureChatwoot = messageHandler.ensureChatwootConversation as jest.MockedFunction<typeof messageHandler.ensureChatwootConversation>;

const mockConversation = {
  id: 'conv-1',
  tenant_id: 't-1',
  platform: 'viber',
  platform_user_id: 'user-1',
  conversation_status: 'ai_active',
  chatwoot_conversation_id: null,
};

const makeTenant = (overrides: any = {}) => ({
  id: 't-1',
  slug: 'test-tenant',
  firm_name: 'Test Firm',
  auto_escalate_media: true,
  media_response_message: null,
  chatwoot_api_token: 'cw-token',
  chatwoot_account_id: 1,
  chatwoot_inbox_id: 2,
  session_timeout_hours: 24,
  ...overrides,
});

const makeSender = (): PlatformSender => ({
  platform: 'viber',
  userId: 'user-1',
  userName: 'Test User',
});

const makeMediaInfo = (overrides: Partial<MediaInfo> = {}): MediaInfo => ({
  type: 'picture',
  url: 'http://example.com/img.jpg',
  ...overrides,
});

const mockMessenger: PlatformMessenger = {
  sendTextMessage: jest.fn().mockResolvedValue(undefined),
};

describe('media-handler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConversationService.getOrCreate.mockResolvedValue(mockConversation as any);
    mockConversationService.addMessage.mockResolvedValue({} as any);
    mockConversationService.setStatus.mockResolvedValue(undefined);
    mockEnsureChatwoot.mockResolvedValue(100);
    mockChatwootService.sendMessage.mockResolvedValue(undefined as any);
    mockEscalationService.logEscalation.mockResolvedValue({} as any);
  });

  it('escalates media to Chatwoot when auto_escalate_media=true and Chatwoot configured', async () => {
    const tenant = makeTenant();
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), 'token-1', mockMessenger);

    expect(mockEnsureChatwoot).toHaveBeenCalled();
    // Incoming media description + outgoing bot response = 2 calls
    expect(mockChatwootService.sendMessage).toHaveBeenCalledTimes(2);
    expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        messageType: 'incoming',
      })
    );
    // Bot response sent to Chatwoot as outgoing
    expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        messageType: 'outgoing',
        content: expect.stringContaining('[AI Bot]'),
      })
    );
    expect(mockConversationService.setStatus).toHaveBeenCalledWith('conv-1', 'human_active');
    expect(mockEscalationService.logEscalation).toHaveBeenCalledWith(
      expect.objectContaining({
        escalation_type: 'media_escalation',
      })
    );
    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      expect.stringContaining('prosleđen')
    );
  });

  it('sends fallback message when auto_escalate_media=true but no Chatwoot', async () => {
    const tenant = makeTenant({ chatwoot_api_token: null });
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

    expect(mockEnsureChatwoot).not.toHaveBeenCalled();
    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      expect.stringContaining('ne podržavamo')
    );
  });

  it('sends custom media_response_message when auto_escalate_media=false', async () => {
    const tenant = makeTenant({
      auto_escalate_media: false,
      media_response_message: 'Pošaljite tekst, molim vas.',
    });
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      'Pošaljite tekst, molim vas.'
    );
    expect(mockEnsureChatwoot).not.toHaveBeenCalled();
  });

  it('sends default message when auto_escalate_media=false and no custom message', async () => {
    const tenant = makeTenant({ auto_escalate_media: false });
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      expect.stringContaining('ne podržavamo')
    );
  });

  it('stores media metadata in message', async () => {
    const mediaInfo = makeMediaInfo({ type: 'file', fileName: 'doc.pdf', fileSize: 1024 });
    const tenant = makeTenant({ auto_escalate_media: false });
    await handleMediaMessage(tenant, makeSender(), mediaInfo, 'token-1', mockMessenger);

    expect(mockConversationService.addMessage).toHaveBeenCalledWith(
      'conv-1',
      'user',
      '[file]',
      'token-1',
      expect.objectContaining({
        media_type: 'file',
        file_name: 'doc.pdf',
      })
    );
  });

  it('logs escalation with correct type when escalating media', async () => {
    const tenant = makeTenant();
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo({ type: 'video' }), null, mockMessenger);

    expect(mockEscalationService.logEscalation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'media_escalation',
        reason: expect.stringContaining('video'),
      })
    );
  });

  it('sends custom fallback when auto_escalate_media=true, no Chatwoot, custom message set', async () => {
    const tenant = makeTenant({
      chatwoot_api_token: null,
      media_response_message: 'Custom no-chatwoot message',
    });
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      'Custom no-chatwoot message'
    );
  });

  it('falls back to response message when ensureChatwootConversation returns null', async () => {
    mockEnsureChatwoot.mockResolvedValue(null as any);
    const tenant = makeTenant({ media_response_message: 'Chatwoot failed fallback' });
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

    expect(mockEnsureChatwoot).toHaveBeenCalled();
    expect(mockChatwootService.sendMessage).not.toHaveBeenCalled();
    expect(mockConversationService.setStatus).not.toHaveBeenCalled();
    expect(mockEscalationService.logEscalation).not.toHaveBeenCalled();
    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      'Chatwoot failed fallback'
    );
  });

  it('does not crash when escalationService.logEscalation rejects', async () => {
    mockEscalationService.logEscalation.mockRejectedValue(new Error('DB down'));
    const tenant = makeTenant();
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), 'token-1', mockMessenger);

    expect(mockEscalationService.logEscalation).toHaveBeenCalled();
    // Should still send user message even if escalation logging fails
    expect(mockMessenger.sendTextMessage).toHaveBeenCalledWith(
      tenant,
      'user-1',
      expect.stringContaining('prosleđen')
    );
  });

  it('stores assistant response message after sending to user', async () => {
    const tenant = makeTenant({ auto_escalate_media: false });
    await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

    // First call: user media, second call: assistant response
    expect(mockConversationService.addMessage).toHaveBeenCalledTimes(2);
    expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
      2,
      'conv-1',
      'assistant',
      expect.stringContaining('ne podržavamo'),
    );
  });

  it('handles media with null URL (Telegram without file retrieval)', async () => {
    const mediaInfo = makeMediaInfo({ type: 'photo', url: null, fileId: 'tg-file-123' });
    const tenant = makeTenant();
    await handleMediaMessage(tenant, makeSender(), mediaInfo, null, mockMessenger);

    // Chatwoot message should include fileId reference
    expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining('tg-file-123'),
      })
    );
  });

  it('includes all fields in Chatwoot description when present', async () => {
    const mediaInfo: MediaInfo = {
      type: 'document',
      url: 'http://example.com/doc.pdf',
      fileId: 'tg-123',
      mediaId: 'wa-456',
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
    };
    const tenant = makeTenant();
    await handleMediaMessage(tenant, makeSender(), mediaInfo, null, mockMessenger);

    const sentContent = (mockChatwootService.sendMessage as jest.Mock).mock.calls[0][0].content;
    expect(sentContent).toContain('document');
    expect(sentContent).toContain('report.pdf');
    expect(sentContent).toContain('application/pdf');
    expect(sentContent).toContain('http://example.com/doc.pdf');
    expect(sentContent).toContain('tg-123');
    expect(sentContent).toContain('wa-456');
  });

  it('builds minimal description when only type is available', async () => {
    const mediaInfo: MediaInfo = { type: 'audio', url: null };
    const tenant = makeTenant();
    await handleMediaMessage(tenant, makeSender(), mediaInfo, null, mockMessenger);

    const sentContent = (mockChatwootService.sendMessage as jest.Mock).mock.calls[0][0].content;
    expect(sentContent).toBe('[Media: audio]');
  });

  describe('sanitizeMediaUrl (via buildMediaDescription)', () => {
    it('strips Telegram bot token from file URLs', () => {
      const mediaInfo: MediaInfo = {
        type: 'photo',
        url: 'https://api.telegram.org/file/bot123456:ABC-DEF/photos/file_0.jpg',
      };
      const desc = buildMediaDescription(mediaInfo);
      expect(desc).toContain('[Telegram file: photos/file_0.jpg]');
      expect(desc).not.toContain('bot123456:ABC-DEF');
    });

    it('passes through non-Telegram URLs unchanged', () => {
      const mediaInfo: MediaInfo = {
        type: 'picture',
        url: 'http://example.com/img.jpg',
      };
      const desc = buildMediaDescription(mediaInfo);
      expect(desc).toContain('URL: http://example.com/img.jpg');
    });

    it('handles null URL without crashing', () => {
      const mediaInfo: MediaInfo = { type: 'audio', url: null };
      const desc = buildMediaDescription(mediaInfo);
      expect(desc).toBe('[Media: audio]');
      expect(desc).not.toContain('URL:');
    });
  });

  describe('conversation_status check', () => {
    it('forwards media to Chatwoot when conversation is human_active', async () => {
      mockConversationService.getOrCreate.mockResolvedValue({
        ...mockConversation,
        conversation_status: 'human_active',
        chatwoot_conversation_id: 200,
      } as any);
      const tenant = makeTenant();
      await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

      // Should forward to existing Chatwoot conversation
      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 200,
          messageType: 'incoming',
        })
      );
      // Should NOT escalate or send bot response to user
      expect(mockEnsureChatwoot).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
      expect(mockConversationService.setStatus).not.toHaveBeenCalled();
    });

    it('forwards media to Chatwoot when conversation is pending_human', async () => {
      mockConversationService.getOrCreate.mockResolvedValue({
        ...mockConversation,
        conversation_status: 'pending_human',
        chatwoot_conversation_id: 300,
      } as any);
      const tenant = makeTenant();
      await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

      expect(mockChatwootService.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 300,
          messageType: 'incoming',
        })
      );
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
    });

    it('does not forward when human_active but no Chatwoot token', async () => {
      mockConversationService.getOrCreate.mockResolvedValue({
        ...mockConversation,
        conversation_status: 'human_active',
        chatwoot_conversation_id: 200,
      } as any);
      const tenant = makeTenant({ chatwoot_api_token: null });
      await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

      // No Chatwoot token → sendMessage should not be called
      expect(mockChatwootService.sendMessage).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
    });

    it('does not forward when human_active but no chatwoot_conversation_id', async () => {
      mockConversationService.getOrCreate.mockResolvedValue({
        ...mockConversation,
        conversation_status: 'human_active',
        chatwoot_conversation_id: null,
      } as any);
      const tenant = makeTenant();
      await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

      expect(mockChatwootService.sendMessage).not.toHaveBeenCalled();
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
    });
  });

  describe('outgoing Chatwoot message after escalation', () => {
    it('sends bot response as outgoing message to Chatwoot', async () => {
      const tenant = makeTenant();
      await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

      const calls = (mockChatwootService.sendMessage as jest.Mock).mock.calls;
      expect(calls).toHaveLength(2);

      // First call: incoming media description
      expect(calls[0][0].messageType).toBe('incoming');
      expect(calls[0][0].content).toContain('[Media:');

      // Second call: outgoing bot response with [AI Bot] prefix
      expect(calls[1][0].messageType).toBe('outgoing');
      expect(calls[1][0].content).toMatch(/^\[AI Bot\]/);
      expect(calls[1][0].conversationId).toBe(100);
    });
  });

  describe('sanitizeFileName (via buildMediaDescription)', () => {
    it('strips HTML tags from file names', () => {
      const mediaInfo: MediaInfo = {
        type: 'document',
        url: null,
        fileName: '<script>alert(1)</script>evil.pdf',
      };
      const desc = buildMediaDescription(mediaInfo);
      expect(desc).toContain('File: alert(1)evil.pdf');
      expect(desc).not.toContain('<script>');
    });

    it('truncates very long file names to 200 chars', () => {
      const mediaInfo: MediaInfo = {
        type: 'document',
        url: null,
        fileName: 'a'.repeat(300) + '.pdf',
      };
      const desc = buildMediaDescription(mediaInfo);
      const fileLine = desc.split('\n').find(l => l.startsWith('File:'))!;
      // "File: " (6 chars) + 200 chars + "…" (1 char)
      expect(fileLine.length).toBe(6 + 200 + 1);
    });

    it('passes through normal file names unchanged', () => {
      const mediaInfo: MediaInfo = {
        type: 'document',
        url: null,
        fileName: 'report-2024.pdf',
      };
      const desc = buildMediaDescription(mediaInfo);
      expect(desc).toContain('File: report-2024.pdf');
    });
  });

  describe('forwardMediaToChatwoot error handling', () => {
    it('does not throw when Chatwoot sendMessage fails during human_active forwarding', async () => {
      mockConversationService.getOrCreate.mockResolvedValue({
        ...mockConversation,
        conversation_status: 'human_active',
        chatwoot_conversation_id: 200,
      } as any);
      mockChatwootService.sendMessage.mockRejectedValue(new Error('Chatwoot down'));
      const tenant = makeTenant();

      // Should not throw
      await handleMediaMessage(tenant, makeSender(), makeMediaInfo(), null, mockMessenger);

      expect(mockChatwootService.sendMessage).toHaveBeenCalled();
      // User should not receive any confusing bot message
      expect(mockMessenger.sendTextMessage).not.toHaveBeenCalled();
    });
  });
});
