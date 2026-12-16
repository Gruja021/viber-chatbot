import axios from 'axios';
import { telegramService } from '../telegram.service';

jest.mock('axios');
const mockAxios = axios as jest.Mocked<typeof axios>;

describe('telegramService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sendTextMessage', () => {
    it('sends message via Telegram API', async () => {
      mockAxios.post.mockResolvedValue({ data: { ok: true } });

      await telegramService.sendTextMessage('bot-token', 123, 'Hello');

      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.telegram.org/botbot-token/sendMessage',
        { chat_id: 123, text: 'Hello' }
      );
    });

    it('throws on network error', async () => {
      mockAxios.post.mockRejectedValue(new Error('Network error'));
      await expect(
        telegramService.sendTextMessage('bot-token', 123, 'Hello')
      ).rejects.toThrow('Network error');
    });
  });

  describe('setWebhook', () => {
    it('registers webhook URL with secret token', async () => {
      mockAxios.post.mockResolvedValue({ data: { ok: true } });

      await telegramService.setWebhook('bot-token', 'https://example.com/webhook');

      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.telegram.org/botbot-token/setWebhook',
        expect.objectContaining({
          url: 'https://example.com/webhook',
          allowed_updates: ['message'],
          secret_token: expect.any(String),
        })
      );
    });

    it('throws when API returns not ok', async () => {
      mockAxios.post.mockResolvedValue({ data: { ok: false, description: 'Bad request' } });
      await expect(
        telegramService.setWebhook('bot-token', 'https://example.com/webhook')
      ).rejects.toThrow('Telegram setWebhook failed: Bad request');
    });
  });

  describe('getFileUrl', () => {
    it('returns file URL on success', async () => {
      mockAxios.get.mockResolvedValue({
        data: { ok: true, result: { file_path: 'photos/file_0.jpg' } },
      });

      const url = await telegramService.getFileUrl('bot-token', 'file-abc');
      expect(url).toBe('https://api.telegram.org/file/botbot-token/photos/file_0.jpg');
      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://api.telegram.org/botbot-token/getFile',
        { params: { file_id: 'file-abc' } }
      );
    });

    it('returns null when API returns ok: false', async () => {
      mockAxios.get.mockResolvedValue({
        data: { ok: false, description: 'Bad Request: invalid file_id' },
      });

      const url = await telegramService.getFileUrl('bot-token', 'bad-id');
      expect(url).toBeNull();
    });

    it('returns null when file_path is missing', async () => {
      mockAxios.get.mockResolvedValue({
        data: { ok: true, result: {} },
      });

      const url = await telegramService.getFileUrl('bot-token', 'file-abc');
      expect(url).toBeNull();
    });

    it('returns null on network error', async () => {
      mockAxios.get.mockRejectedValue(new Error('Network error'));

      const url = await telegramService.getFileUrl('bot-token', 'file-abc');
      expect(url).toBeNull();
    });
  });

  describe('getMe', () => {
    it('returns bot info', async () => {
      const botInfo = { id: 123, first_name: 'TestBot', username: 'test_bot' };
      mockAxios.get.mockResolvedValue({ data: { ok: true, result: botInfo } });

      const result = await telegramService.getMe('bot-token');
      expect(result).toEqual(botInfo);
      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://api.telegram.org/botbot-token/getMe'
      );
    });

    it('throws when API returns not ok', async () => {
      mockAxios.get.mockResolvedValue({ data: { ok: false, description: 'Unauthorized' } });
      await expect(telegramService.getMe('bad-token')).rejects.toThrow('Telegram getMe failed: Unauthorized');
    });
  });
});
