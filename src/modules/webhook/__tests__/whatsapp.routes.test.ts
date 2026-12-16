import request from 'supertest';
import { app } from '../../../app';
import { tenantService } from '../../tenant/tenant.service';
import { whatsappService } from '../whatsapp.service';
import * as messageHandler from '../message-handler';
import * as mediaHandler from '../media-handler';

jest.mock('../../tenant/tenant.service');
jest.mock('../whatsapp.service', () => {
  const actual = jest.requireActual('../whatsapp.service');
  return {
    ...actual,
    whatsappService: {
      sendTextMessage: jest.fn(),
    },
  };
});
jest.mock('../message-handler');
jest.mock('../media-handler');

const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;
const mockWhatsAppService = whatsappService as jest.Mocked<typeof whatsappService>;
const mockHandleIncoming = messageHandler.handleIncomingMessage as jest.MockedFunction<typeof messageHandler.handleIncomingMessage>;
const mockHandleMedia = mediaHandler.handleMediaMessage as jest.MockedFunction<typeof mediaHandler.handleMediaMessage>;

const mockTenant = {
  id: 't-1',
  slug: 'test-tenant',
  firm_name: 'Test Firm',
  viber_auth_token: null,
  telegram_bot_token: null,
  whatsapp_phone_number_id: '123456789',
  whatsapp_access_token: 'wa-access-token',
  status: 'active' as const,
  chatwoot_api_token: null,
  chatwoot_account_id: null,
  chatwoot_inbox_id: null,
  database_type: null,
  database_credentials: null,
  system_prompt: 'You are helpful.',
  timezone: 'Europe/Belgrade',
  working_hours: {},
  handover_keywords: [],
  created_at: new Date(),
  updated_at: new Date(),
};

function makeWebhookPayload(text = 'Zdravo', from = '381601234567') {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'entry-1',
      changes: [{
        value: {
          messaging_product: 'whatsapp',
          metadata: {
            display_phone_number: '15551234567',
            phone_number_id: '123456789',
          },
          contacts: [{ profile: { name: 'John' }, wa_id: from }],
          messages: [{
            from,
            id: 'wamid.abc123',
            timestamp: '1234567890',
            type: 'text',
            text: { body: text },
          }],
        },
        field: 'messages',
      }],
    }],
  };
}

describe('whatsapp.routes integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHandleIncoming.mockResolvedValue(undefined);
    mockHandleMedia.mockResolvedValue(undefined);
  });

  describe('GET /api/whatsapp/webhook (challenge-response)', () => {
    it('returns challenge when verify_token matches', async () => {
      const res = await request(app)
        .get('/api/whatsapp/webhook')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': 'test-whatsapp-verify-token',
          'hub.challenge': 'challenge-123',
        });

      expect(res.status).toBe(200);
      expect(res.text).toBe('challenge-123');
    });

    it('returns 403 when verify_token does not match', async () => {
      const res = await request(app)
        .get('/api/whatsapp/webhook')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': 'wrong-token',
          'hub.challenge': 'challenge-123',
        });

      expect(res.status).toBe(403);
    });

    it('returns 403 when hub.mode is not subscribe', async () => {
      const res = await request(app)
        .get('/api/whatsapp/webhook')
        .query({
          'hub.mode': 'unsubscribe',
          'hub.verify_token': 'test-whatsapp-verify-token',
          'hub.challenge': 'challenge-123',
        });

      expect(res.status).toBe(403);
    });

    it('returns 403 when WHATSAPP_VERIFY_TOKEN is not configured', async () => {
      const original = process.env.WHATSAPP_VERIFY_TOKEN;
      process.env.WHATSAPP_VERIFY_TOKEN = '';

      // Re-import env to pick up change
      const { env } = require('../../../config/env');
      const savedToken = env.WHATSAPP_VERIFY_TOKEN;
      (env as any).WHATSAPP_VERIFY_TOKEN = '';

      const res = await request(app)
        .get('/api/whatsapp/webhook')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': '',
          'hub.challenge': 'challenge-123',
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Verification not configured');

      // Restore
      (env as any).WHATSAPP_VERIFY_TOKEN = savedToken;
      process.env.WHATSAPP_VERIFY_TOKEN = original;
    });
  });

  describe('POST /api/whatsapp/webhook', () => {
    it('returns 200 for valid WhatsApp message', async () => {
      mockTenantService.getByWhatsAppPhoneNumberId.mockResolvedValue(mockTenant as any);

      const res = await request(app)
        .post('/api/whatsapp/webhook')
        .send(makeWebhookPayload());

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });

    it('calls handleIncomingMessage for text messages', async () => {
      mockTenantService.getByWhatsAppPhoneNumberId.mockResolvedValue(mockTenant as any);

      await request(app)
        .post('/api/whatsapp/webhook')
        .send(makeWebhookPayload('Pitanje', '381609876543'));

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(mockHandleIncoming).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          platform: 'whatsapp',
          userId: '381609876543',
          userName: 'John',
        }),
        'Pitanje',
        'wamid.abc123',
        expect.anything()
      );
    });

    it('returns 200 but does not process when tenant not found', async () => {
      mockTenantService.getByWhatsAppPhoneNumberId.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/whatsapp/webhook')
        .send(makeWebhookPayload());

      expect(res.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 50));
      expect(mockHandleIncoming).not.toHaveBeenCalled();
    });

    it('returns 200 for status update without processing', async () => {
      const res = await request(app)
        .post('/api/whatsapp/webhook')
        .send({
          object: 'whatsapp_business_account',
          entry: [{
            id: 'entry-1',
            changes: [{
              value: {
                messaging_product: 'whatsapp',
                metadata: {
                  display_phone_number: '15551234567',
                  phone_number_id: '123456789',
                },
                statuses: [{ id: 'wamid.abc', status: 'delivered' }],
              },
              field: 'messages',
            }],
          }],
        });

      expect(res.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 50));
      expect(mockHandleIncoming).not.toHaveBeenCalled();
    });

    it('returns 200 for non-whatsapp_business_account event', async () => {
      const res = await request(app)
        .post('/api/whatsapp/webhook')
        .send({ object: 'page', entry: [] });

      expect(res.status).toBe(200);
      expect(mockHandleIncoming).not.toHaveBeenCalled();
    });

    it('routes image messages to handleMediaMessage', async () => {
      mockTenantService.getByWhatsAppPhoneNumberId.mockResolvedValue(mockTenant as any);

      const imagePayload = {
        object: 'whatsapp_business_account',
        entry: [{
          id: 'entry-1',
          changes: [{
            value: {
              messaging_product: 'whatsapp',
              metadata: {
                display_phone_number: '15551234567',
                phone_number_id: '123456789',
              },
              contacts: [{ profile: { name: 'John' }, wa_id: '381601234567' }],
              messages: [{
                from: '381601234567',
                id: 'wamid.img123',
                timestamp: '1234567890',
                type: 'image',
                image: { id: 'media-img-1', mime_type: 'image/jpeg' },
              }],
            },
            field: 'messages',
          }],
        }],
      };

      await request(app)
        .post('/api/whatsapp/webhook')
        .send(imagePayload);

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(mockHandleMedia).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          platform: 'whatsapp',
          userId: '381601234567',
        }),
        expect.objectContaining({
          type: 'image',
          mediaId: 'media-img-1',
        }),
        'wamid.img123',
        expect.anything()
      );
      expect(mockHandleIncoming).not.toHaveBeenCalled();
    });

    it('does not crash when media message has no sender phone', async () => {
      mockTenantService.getByWhatsAppPhoneNumberId.mockResolvedValue(mockTenant as any);

      const noSenderPayload = {
        object: 'whatsapp_business_account',
        entry: [{
          id: 'entry-1',
          changes: [{
            value: {
              messaging_product: 'whatsapp',
              metadata: {
                display_phone_number: '15551234567',
                phone_number_id: '123456789',
              },
              // No contacts, messages has no from
              messages: [{
                from: '',
                id: 'wamid.img456',
                timestamp: '1234567890',
                type: 'image',
                image: { id: 'media-img-2', mime_type: 'image/png' },
              }],
            },
            field: 'messages',
          }],
        }],
      };

      const res = await request(app)
        .post('/api/whatsapp/webhook')
        .send(noSenderPayload);

      expect(res.status).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 50));
      // getWhatsAppSenderPhone returns empty string (falsy), so handleMediaMessage should NOT be called
      expect(mockHandleMedia).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/whatsapp/test-message', () => {
    it('returns 401 when no authorization header', async () => {
      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .send({ tenant_id: 't-1', to: '381601234567' });

      expect(res.status).toBe(401);
    });

    it('returns 400 when tenant_id is missing', async () => {
      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .set('Authorization', 'Bearer test-admin-token')
        .send({ to: '381601234567' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('tenant_id and to are required');
    });

    it('returns 400 when to is missing', async () => {
      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .set('Authorization', 'Bearer test-admin-token')
        .send({ tenant_id: 't-1' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('tenant_id and to are required');
    });

    it('returns 404 when tenant not found', async () => {
      mockTenantService.getById.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .set('Authorization', 'Bearer test-admin-token')
        .send({ tenant_id: 'nonexistent', to: '381601234567' });

      expect(res.status).toBe(404);
    });

    it('returns 400 when tenant has no WhatsApp credentials', async () => {
      mockTenantService.getById.mockResolvedValue({
        ...mockTenant,
        whatsapp_access_token: null,
        whatsapp_phone_number_id: null,
      } as any);

      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .set('Authorization', 'Bearer test-admin-token')
        .send({ tenant_id: 't-1', to: '381601234567' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Tenant has no WhatsApp credentials configured');
    });

    it('sends test message successfully', async () => {
      mockTenantService.getById.mockResolvedValue(mockTenant as any);
      mockWhatsAppService.sendTextMessage.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .set('Authorization', 'Bearer test-admin-token')
        .send({ tenant_id: 't-1', to: '381601234567' });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Test message sent');
      expect(res.body.phone_number_id).toBe('123456789');
      expect(mockWhatsAppService.sendTextMessage).toHaveBeenCalledWith(
        'wa-access-token',
        '123456789',
        '381601234567',
        expect.stringContaining('Test Firm')
      );
    });

    it('returns 500 when sendTextMessage fails', async () => {
      mockTenantService.getById.mockResolvedValue(mockTenant as any);
      mockWhatsAppService.sendTextMessage.mockRejectedValue(new Error('API error'));

      const res = await request(app)
        .post('/api/whatsapp/test-message')
        .set('Authorization', 'Bearer test-admin-token')
        .send({ tenant_id: 't-1', to: '381601234567' });

      expect(res.status).toBe(500);
    });
  });
});
