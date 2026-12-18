import crypto from 'crypto';
import axios from 'axios';
import { logger } from '../../config/logger';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

export function verifyWebhookSignature(appSecret: string, signature: string | undefined, rawBody: Buffer): boolean {
  if (!signature) return false;

  const expectedSig = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');

  const expected = `sha256=${expectedSig}`;

  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expected, 'utf8'));
}

export const whatsappService = {
  async getMediaUrl(accessToken: string, mediaId: string): Promise<string | null> {
    try {
      const response = await axios.get(`${GRAPH_API_BASE}/${mediaId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      return response.data?.url || null;
    } catch (err) {
      logger.error({ err, mediaId }, 'Failed to get WhatsApp media URL');
      return null;
    }
  },

  async sendTextMessage(accessToken: string, phoneNumberId: string, to: string, text: string): Promise<void> {
    try {
      const response = await axios.post(
        `${GRAPH_API_BASE}/${phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: text },
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data.error) {
        logger.error({ error: response.data.error }, 'WhatsApp API returned error');
      }
    } catch (err) {
      logger.error({ err }, 'Failed to send WhatsApp message');
      throw err;
    }
  },
};
