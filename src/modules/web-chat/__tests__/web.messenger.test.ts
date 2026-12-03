import { webMessenger } from '../web.messenger';
import { webChatService } from '../web-chat.service';

jest.mock('../web-chat.service');

const mockWebChatService = webChatService as jest.Mocked<typeof webChatService>;

describe('web.messenger', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('implements PlatformMessenger interface', () => {
    expect(webMessenger.sendTextMessage).toBeDefined();
    expect(typeof webMessenger.sendTextMessage).toBe('function');
  });

  it('calls webChatService.sendMessage with correct params', async () => {
    const tenant = { id: 'tenant-1', slug: 'test', firm_name: 'Test' };

    await webMessenger.sendTextMessage(tenant, 'session-123', 'Hello from AI');

    expect(mockWebChatService.sendMessage).toHaveBeenCalledWith(
      'tenant-1',
      'session-123',
      'Hello from AI',
      'bot'
    );
  });

  it('uses tenant.id (not slug) as tenantId', async () => {
    const tenant = { id: 'uuid-tenant-id', slug: 'my-slug', firm_name: 'Firm' };

    await webMessenger.sendTextMessage(tenant, 'sess-1', 'Reply');

    expect(mockWebChatService.sendMessage).toHaveBeenCalledWith(
      'uuid-tenant-id',
      'sess-1',
      'Reply',
      'bot'
    );
  });

  it('always sends with bot sender type (not agent)', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' };

    await webMessenger.sendTextMessage(tenant, 'sess-1', 'AI response');

    const senderType = mockWebChatService.sendMessage.mock.calls[0][3];
    expect(senderType).toBe('bot');
  });

  it('does not throw when webChatService.sendMessage returns false', async () => {
    mockWebChatService.sendMessage.mockReturnValue(false);
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' };

    await expect(
      webMessenger.sendTextMessage(tenant, 'disconnected-sess', 'Hello')
    ).resolves.not.toThrow();
  });
});
