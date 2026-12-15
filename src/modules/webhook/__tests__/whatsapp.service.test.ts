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
