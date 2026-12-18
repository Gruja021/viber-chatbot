import { Request, Response } from 'express';
import { logger } from '../../config/logger';
import { telegramService } from './telegram.service';
import { handleIncomingMessage, handleWelcomeMessage } from './message-handler';
import { PlatformMessenger, PlatformSender } from '../../types/platform';
import {
  TelegramUpdate,
  isTelegramTextMessage,
  getTelegramTextContent,
  getTelegramSenderName,
  isTelegramMediaMessage,
  getTelegramMediaInfo,
} from '../../utils/telegram-helpers';
import { handleMediaMessage } from './media-handler';

const telegramMessenger: PlatformMessenger = {
  async sendTextMessage(tenant: any, receiverId: string, text: string): Promise<void> {
    await telegramService.sendTextMessage(tenant.telegram_bot_token, receiverId, text);
  },
};

export async function handleTelegramWebhook(req: Request, res: Response) {
  const tenant = req.tenant!;
  const update = req.body as TelegramUpdate;

  logger.info({ updateId: update.update_id, tenantSlug: tenant.slug }, 'Telegram update received');

  // Acknowledge immediately
  res.status(200).json({ ok: true });

  try {
    if (!isTelegramTextMessage(update)) {
      if (isTelegramMediaMessage(update)) {
        const message = update.message!;
        const mediaInfo = getTelegramMediaInfo(update);
        if (mediaInfo) {
          if (mediaInfo.fileId && tenant.telegram_bot_token) {
            try {
              const rawUrl = await telegramService.getFileUrl(tenant.telegram_bot_token, mediaInfo.fileId);
              // Preserve raw URL for media download (never stored in DB)
              if (rawUrl) {
                mediaInfo.downloadUrl = rawUrl;
                // Strip bot token from URL before storing — only keep the file path
                const pathMatch = rawUrl.match(/\/file\/bot[^/]+\/(.+)$/);
                mediaInfo.url = pathMatch ? `[Telegram file: ${pathMatch[1]}]` : rawUrl;
              }
            } catch (fileErr) {
              logger.warn({ err: fileErr, tenantSlug: tenant.slug, fileId: mediaInfo.fileId }, 'Failed to resolve Telegram file URL, continuing with fileId only');
            }
          }
          const sender: PlatformSender = {
            platform: 'telegram',
            userId: String(message.chat.id),
            userName: getTelegramSenderName(message),
          };
          await handleMediaMessage(
            tenant,
            sender,
            mediaInfo,
            String(message.message_id),
            telegramMessenger
          );
          return;
        }
      }
      logger.info({ tenantSlug: tenant.slug }, 'Non-text Telegram message, ignoring');
      return;
    }

    const message = update.message!;
    const text = getTelegramTextContent(update);
    if (!text) {
      logger.info({ tenantSlug: tenant.slug }, 'Empty text content, ignoring');
      return;
    }
    logger.info({ tenantSlug: tenant.slug, text, chatId: message.chat.id }, 'Processing Telegram text message');

    const sender: PlatformSender = {
      platform: 'telegram',
      userId: String(message.chat.id),
      userName: getTelegramSenderName(message),
    };

    // Telegram /start command is like conversation_started
    if (text === '/start') {
      await handleWelcomeMessage(tenant, sender, telegramMessenger);
      return;
    }

    await handleIncomingMessage(
      tenant,
      sender,
      text,
      String(message.message_id),
      telegramMessenger
    );
  } catch (err) {
    logger.error({ err, tenantSlug: tenant.slug, updateId: update.update_id }, 'Error processing Telegram webhook');
  }
}
