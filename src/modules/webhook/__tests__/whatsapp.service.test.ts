import axios from 'axios';
import { whatsappService, verifyWebhookSignature } from '../whatsapp.service';
import crypto from 'crypto';

jest.mock('axios');
const mockAxios = axios as jest.Mocked<typeof axios>;

describe('whatsappService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sendTextMessage', () => {
    it('sends message via WhatsApp Cloud API', async () => {
      mockAxios.post.mockResolvedValue({ data: { messages: [{ id: 'wamid.123' }] } });

      await whatsappService.sendTextMessage('access-token', '123456789', '381601234567', 'Hello');

      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://graph.facebook.com/v21.0/123456789/messages',
        {
          messaging_product: 'whatsapp',
          to: '381601234567',
          type: 'text',
          text: { body: 'Hello' },
        },
        {
          headers: {
            Authorization: 'Bearer access-token',
            'Content-Type': 'application/json',
          },
        }
      );
    });

    it('throws on network error', async () => {
      mockAxios.post.mockRejectedValue(new Error('Network error'));
      await expect(
        whatsappService.sendTextMessage('token', '123', '456', 'Hello')
      ).rejects.toThrow('Network error');
    });
  });

  describe('getMediaUrl', () => {
    it('returns media URL on success', async () => {
      mockAxios.get.mockResolvedValue({
        data: { url: 'https://lookaside.fbsbx.com/whatsapp_business/media/12345' },
      });

      const result = await whatsappService.getMediaUrl('access-token', 'media-123');

      expect(result).toBe('https://lookaside.fbsbx.com/whatsapp_business/media/12345');
      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://graph.facebook.com/v21.0/media-123',
        { headers: { Authorization: 'Bearer access-token' } }
      );
    });

    it('returns null when response has no url field', async () => {
      mockAxios.get.mockResolvedValue({ data: {} });

      const result = await whatsappService.getMediaUrl('access-token', 'media-123');

      expect(result).toBeNull();
    });

    it('returns null on API error', async () => {
      mockAxios.get.mockRejectedValue(new Error('401 Unauthorized'));

      const result = await whatsappService.getMediaUrl('bad-token', 'media-123');

      expect(result).toBeNull();
    });

    it('returns null on network error', async () => {
      mockAxios.get.mockRejectedValue(new Error('Network error'));

      const result = await whatsappService.getMediaUrl('access-token', 'media-123');

      expect(result).toBeNull();
    });
  });
});

describe('verifyWebhookSignature', () => {
  const appSecret = 'test-app-secret';
  const rawBody = Buffer.from('{"test":"payload"}');

  it('returns true for valid signature', () => {
    const hmac = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
    const signature = `sha256=${hmac}`;
    expect(verifyWebhookSignature(appSecret, signature, rawBody)).toBe(true);
  });

  it('returns false for invalid signature', () => {
    expect(verifyWebhookSignature(appSecret, 'sha256=invalid', rawBody)).toBe(false);
  });

  it('returns false for missing signature', () => {
    expect(verifyWebhookSignature(appSecret, undefined, rawBody)).toBe(false);
  });

  it('returns false for wrong length signature', () => {
    expect(verifyWebhookSignature(appSecret, 'sha256=abc', rawBody)).toBe(false);
  });
});
