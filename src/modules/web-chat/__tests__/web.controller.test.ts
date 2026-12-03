import { handleWebChatMessage } from '../web.controller';
import { handleIncomingMessage } from '../../webhook/message-handler';

jest.mock('../../webhook/message-handler');

const mockHandleIncomingMessage = handleIncomingMessage as jest.MockedFunction<typeof handleIncomingMessage>;

describe('web.controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHandleIncomingMessage.mockResolvedValue();
  });

  it('calls handleIncomingMessage with correct PlatformSender', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' } as any;
    const sessionId = 'abcdef12-3456-7890-abcd-ef1234567890';

    await handleWebChatMessage(tenant, sessionId, 'Hello');

    expect(mockHandleIncomingMessage).toHaveBeenCalledWith(
      tenant,
      {
        platform: 'web',
        userId: sessionId,
        userName: 'Web User abcdef12',
      },
      'Hello',
      null,
      expect.any(Object) // webMessenger
    );
  });

  it('uses first 8 chars of sessionId for userName', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' } as any;
    const sessionId = '12345678-aaaa-bbbb-cccc-dddddddddddd';

    await handleWebChatMessage(tenant, sessionId, 'Hi');

    const calledSender = mockHandleIncomingMessage.mock.calls[0][1];
    expect(calledSender.userName).toBe('Web User 12345678');
  });

  it('passes null as message token', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' } as any;

    await handleWebChatMessage(tenant, 'session-1', 'Test');

    const calledToken = mockHandleIncomingMessage.mock.calls[0][3];
    expect(calledToken).toBeNull();
  });

  it('handles short sessionId (less than 8 chars) without crashing', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' } as any;

    await handleWebChatMessage(tenant, 'abc', 'Hello');

    const calledSender = mockHandleIncomingMessage.mock.calls[0][1];
    expect(calledSender.userName).toBe('Web User abc');
    expect(calledSender.userId).toBe('abc');
  });

  it('propagates error from handleIncomingMessage', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' } as any;
    mockHandleIncomingMessage.mockRejectedValue(new Error('AI failure'));

    await expect(handleWebChatMessage(tenant, 'sess-1', 'Hello')).rejects.toThrow('AI failure');
  });

  it('passes webMessenger as the messenger argument', async () => {
    const tenant = { id: 't1', slug: 'test', firm_name: 'Test' } as any;

    await handleWebChatMessage(tenant, 'sess-1', 'Hello');

    const calledMessenger = mockHandleIncomingMessage.mock.calls[0][4];
    expect(calledMessenger).toBeDefined();
    expect(typeof calledMessenger.sendTextMessage).toBe('function');
  });

  it('always sets platform to web regardless of tenant', async () => {
    const tenant = { id: 't-viber', slug: 'viber-shop', firm_name: 'Viber Shop' } as any;

    await handleWebChatMessage(tenant, 'sess-1', 'Hello');

    const calledSender = mockHandleIncomingMessage.mock.calls[0][1];
    expect(calledSender.platform).toBe('web');
  });
});
