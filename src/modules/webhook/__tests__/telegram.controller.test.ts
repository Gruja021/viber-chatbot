import { handleTelegramWebhook } from '../telegram.controller';
import * as messageHandler from '../message-handler';
import * as mediaHandler from '../media-handler';
import { telegramService } from '../telegram.service';

jest.mock('../message-handler');
jest.mock('../media-handler');
jest.mock('../telegram.service');

const mockHandleIncoming = messageHandler.handleIncomingMessage as jest.MockedFunction<typeof messageHandler.handleIncomingMessage>;
const mockHandleWelcome = messageHandler.handleWelcomeMessage as jest.MockedFunction<typeof messageHandler.handleWelcomeMessage>;
const mockHandleMedia = mediaHandler.handleMediaMessage as jest.MockedFunction<typeof mediaHandler.handleMediaMessage>;
const mockTelegramService = telegramService as jest.Mocked<typeof telegramService>;

const makeTenant = (overrides: any = {}) => ({
  id: 't-1',
  slug: 'test-tenant',
  firm_name: 'Test Firm',
  telegram_bot_token: 'tg-token',
  ...overrides,
});

const makeReq = (body: any, tenantOverrides: any = {}) => ({
  tenant: makeTenant(tenantOverrides),
  body,
} as any);

const makeRes = () => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('telegram.controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHandleIncoming.mockResolvedValue(undefined);
    mockHandleWelcome.mockResolvedValue(undefined);
    mockHandleMedia.mockResolvedValue(undefined);
    mockTelegramService.getFileUrl.mockResolvedValue('https://api.telegram.org/file/bot-token/photos/file.jpg');
  });

  it('acknowledges immediately with 200', async () => {
    const res = makeRes();
    await handleTelegramWebhook(makeReq({ update_id: 1 }), res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ ok: true });
  });

  it('ignores non-text, non-media messages', async () => {
    const res = makeRes();
    await handleTelegramWebhook(makeReq({
      update_id: 1,
      message: {
        message_id: 100,
        chat: { id: 123, type: 'private' },
        date: 1234567890,
        // no text, no from, no media
      },
    }), res);

    expect(mockHandleIncoming).not.toHaveBeenCalled();
    expect(mockHandleWelcome).not.toHaveBeenCalled();
    expect(mockHandleMedia).not.toHaveBeenCalled();
  });

  it('routes photo messages to handleMediaMessage with file URL', async () => {
    const res = makeRes();
    await handleTelegramWebhook(makeReq({
      update_id: 1,
      message: {
        message_id: 200,
        from: { id: 456, is_bot: false, first_name: 'John' },
        chat: { id: 456, type: 'private' },
        date: 1234567890,
        photo: [
          { file_id: 'small-id', file_unique_id: 'u1', width: 100, height: 100 },
          { file_id: 'large-id', file_unique_id: 'u2', width: 800, height: 600 },
        ],
      },
    }), res);

    expect(mockTelegramService.getFileUrl).toHaveBeenCalledWith('tg-token', 'large-id');
    expect(mockHandleMedia).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        platform: 'telegram',
        userId: '456',
        userName: 'John',
      }),
      expect.objectContaining({
        type: 'photo',
        fileId: 'large-id',
      }),
      '200',
      expect.anything()
    );
    expect(mockHandleIncoming).not.toHaveBeenCalled();
  });

  it('still routes media when getFileUrl returns null', async () => {
    mockTelegramService.getFileUrl.mockResolvedValue(null);
    const res = makeRes();
    await handleTelegramWebhook(makeReq({
      update_id: 1,
      message: {
        message_id: 300,
        from: { id: 456, is_bot: false, first_name: 'John' },
        chat: { id: 456, type: 'private' },
        date: 1234567890,
        document: { file_id: 'doc-id', file_unique_id: 'u1', file_name: 'test.pdf' },
      },
    }), res);

    expect(mockTelegramService.getFileUrl).toHaveBeenCalledWith('tg-token', 'doc-id');
    expect(mockHandleMedia).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        type: 'document',
        url: null,
        fileId: 'doc-id',
      }),
      '300',
      expect.anything()
    );
  });

  it('handles /start as welcome message', async () => {
    const res = makeRes();
    await handleTelegramWebhook(makeReq({
      update_id: 1,
      message: {
        message_id: 100,
        from: { id: 456, is_bot: false, first_name: 'John', last_name: 'Doe' },
        chat: { id: 456, type: 'private' },
        date: 1234567890,
        text: '/start',
      },
    }), res);

    expect(mockHandleWelcome).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        platform: 'telegram',
        userId: '456',
        userName: 'John Doe',
      }),
      expect.anything()
    );
    expect(mockHandleIncoming).not.toHaveBeenCalled();
  });

  it('handles regular text message', async () => {
    const res = makeRes();
    await handleTelegramWebhook(makeReq({
      update_id: 2,
      message: {
        message_id: 101,
        from: { id: 789, is_bot: false, first_name: 'Jane' },
        chat: { id: 789, type: 'private' },
        date: 1234567890,
        text: 'Zdravo!',
      },
    }), res);

    expect(mockHandleIncoming).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        platform: 'telegram',
        userId: '789',
        userName: 'Jane',
      }),
      'Zdravo!',
      '101',
      expect.anything()
    );
  });

  it('does not crash on error', async () => {
    mockHandleIncoming.mockRejectedValue(new Error('boom'));

    const res = makeRes();
    await expect(handleTelegramWebhook(makeReq({
      update_id: 3,
      message: {
        message_id: 102,
        from: { id: 1, is_bot: false, first_name: 'X' },
        chat: { id: 1, type: 'private' },
        date: 1234567890,
        text: 'test',
      },
    }), res)).resolves.not.toThrow();
  });
});
