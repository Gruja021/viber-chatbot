import { Request, Response } from 'express';
import { logger } from '../../config/logger';
import { whatsappService } from './whatsapp.service';
import { handleIncomingMessage } from './message-handler';
import { PlatformMessenger, PlatformSender } from '../../types/platform';
import { tenantService } from '../tenant/tenant.service';
import {
  WhatsAppWebhookPayload,
  isWhatsAppTextMessage,
  getWhatsAppTextContent,
  getWhatsAppSenderPhone,
  getWhatsAppSenderName,
  getWhatsAppMessageId,
  getWhatsAppPhoneNumberId,
  isWhatsAppMediaMessage,
  getWhatsAppMediaInfo,
} from '../../utils/whatsapp-helpers';
import { handleMediaMessage } from './media-handler';

function createWhatsAppMessenger(accessToken: string, phoneNumberId: string): PlatformMessenger {
  return {
    async sendTextMessage(_tenant: any, receiverId: string, text: string): Promise<void> {
      await whatsappService.sendTextMessage(accessToken, phoneNumberId, receiverId, text);
    },
  };
}

export async function handleWhatsAppWebhook(req: Request, res: Response) {
  const payload = req.body as WhatsAppWebhookPayload;

  // Acknowledge immediately — WhatsApp requires 200 within 20 seconds
  res.status(200).json({ status: 'ok' });

  try {
    if (payload.object !== 'whatsapp_business_account') {
      logger.info({ object: payload.object }, 'Non-whatsapp_business_account event, ignoring');
      return;
    }

    // Extract phone_number_id for tenant routing
    const phoneNumberId = getWhatsAppPhoneNumberId(payload);
    if (!phoneNumberId) {
      logger.warn('WhatsApp webhook missing phone_number_id in metadata');
      return;
    }

    // Status updates (delivery receipts) — ignore silently
    const value = payload.entry?.[0]?.changes?.[0]?.value;
    if (value?.statuses && !value?.messages) {
      logger.debug({ phoneNumberId }, 'WhatsApp status update, ignoring');
      return;
    }

    // Resolve tenant by phone_number_id
    const tenant = await tenantService.getByWhatsAppPhoneNumberId(phoneNumberId);
    if (!tenant) {
      logger.warn({ phoneNumberId }, 'No tenant found for WhatsApp phone_number_id');
      return;
    }

    if (!tenant.whatsapp_access_token) {
      logger.warn({ tenantSlug: tenant.slug }, 'Tenant has no WhatsApp access token');
      return;
    }

    if (!isWhatsAppTextMessage(payload)) {
      if (isWhatsAppMediaMessage(payload)) {
        const mediaInfo = getWhatsAppMediaInfo(payload);
        if (mediaInfo) {
          const senderPhone = getWhatsAppSenderPhone(payload);
          if (senderPhone) {
            const sender: PlatformSender = {
              platform: 'whatsapp',
              userId: senderPhone,
              userName: getWhatsAppSenderName(payload),
            };
            const msgId = getWhatsAppMessageId(payload);
            const messenger = createWhatsAppMessenger(tenant.whatsapp_access_token!, phoneNumberId);
            await handleMediaMessage(tenant, sender, mediaInfo, msgId || null, messenger);
          }
          return;
        }
      }
      logger.info({ tenantSlug: tenant.slug }, 'Non-text WhatsApp message, ignoring');
      return;
    }

    const text = getWhatsAppTextContent(payload);
    if (!text) {
      logger.info({ tenantSlug: tenant.slug }, 'Empty text content, ignoring');
      return;
    }

    const senderPhone = getWhatsAppSenderPhone(payload);
    if (!senderPhone) {
      logger.warn({ tenantSlug: tenant.slug }, 'WhatsApp message missing sender phone');
      return;
    }

    const messageId = getWhatsAppMessageId(payload);

    logger.info({ tenantSlug: tenant.slug }, 'Processing WhatsApp text message');

    const sender: PlatformSender = {
      platform: 'whatsapp',
      userId: senderPhone,
      userName: getWhatsAppSenderName(payload),
    };

    const messenger = createWhatsAppMessenger(tenant.whatsapp_access_token, phoneNumberId);

    await handleIncomingMessage(
      tenant,
      sender,
      text,
      messageId || null,
      messenger
    );
  } catch (err) {
    logger.error({ err }, 'Error processing WhatsApp webhook');
  }
}
