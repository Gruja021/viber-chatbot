import { logger } from '../../config/logger';
import { conversationService } from '../conversation/conversation.service';
import { chatwootService } from '../chatwoot/chatwoot.service';
import { escalationService } from '../escalation/escalation.service';
import { ensureChatwootConversation } from './message-handler';
import { downloadMedia } from './media-downloader';
import { compressImage } from './image-processor';
import { mediaStorageService } from '../media-storage/media-storage.service';
import { PlatformSender, PlatformMessenger } from '../../types/platform';
import { MediaInfo } from '../../types/media';
import { Tenant } from '../tenant/tenant.model';
import { Conversation } from '../conversation/conversation.model';

const DEFAULT_MEDIA_RESPONSE = 'Nažalost, trenutno ne podržavamo analizu slika i dokumenata. Molimo vas opišite vaš zahtev tekstom.';
const DEFAULT_ESCALATION_MSG = 'Vaš fajl je prosleđen našem timu. Agent će vam se javiti u najkraćem roku.';

/**
 * Sanitize Telegram file URLs to avoid leaking the bot token.
 * Telegram file URLs contain the bot token: /file/bot<TOKEN>/<path>
 * We strip the token and show only the file path.
 */
function sanitizeMediaUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/file\/bot[^/]+\/(.+)$/);
  if (match) {
    return `[Telegram file: ${match[1]}]`;
  }
  return url;
}

/**
 * Whitelist-based sanitization: only allow safe characters in file names.
 * Prevents injection via user-controlled file names (HTML, path traversal, etc).
 */
function sanitizeFileName(name: string): string {
  const stripped = name.replace(/[^a-zA-Z0-9._\-\s]/g, '').trim();
  return stripped.length > 200 ? stripped.slice(0, 200) : (stripped || 'unnamed');
}

export function buildMediaDescription(mediaInfo: MediaInfo): string {
  const parts = [`[Media: ${mediaInfo.type}]`];
  if (mediaInfo.fileName) parts.push(`File: ${sanitizeFileName(mediaInfo.fileName)}`);
  if (mediaInfo.mimeType) parts.push(`Type: ${mediaInfo.mimeType}`);
  const safeUrl = sanitizeMediaUrl(mediaInfo.url);
  if (safeUrl) parts.push(`URL: ${safeUrl}`);
  if (mediaInfo.fileId) parts.push(`Telegram file_id: ${mediaInfo.fileId}`);
  if (mediaInfo.mediaId) parts.push(`WhatsApp media_id: ${mediaInfo.mediaId}`);
  return parts.join('\n');
}

/**
 * Try to download media and send as attachment to Chatwoot.
 * Falls back to text description if download or upload fails.
 * Returns the Chatwoot message ID if attachment was sent, null otherwise.
 */
async function sendMediaToChatwoot(
  tenant: Tenant,
  conversationId: number,
  mediaInfo: MediaInfo,
  platform: 'viber' | 'telegram' | 'whatsapp' | 'web',
  messageType: 'incoming' | 'outgoing'
): Promise<number | null> {
  // Check storage quotas before attempting download
  try {
    const globalExceeded = await mediaStorageService.isGlobalLimitExceeded();
    if (globalExceeded) {
      logger.warn({ tenantSlug: tenant.slug }, 'Global media storage limit exceeded, sending text only');
      await sendTextDescriptionToChatwoot(tenant, conversationId, mediaInfo, messageType);
      return null;
    }

    const tenantExceeded = await mediaStorageService.isQuotaExceeded(tenant.id);
    if (tenantExceeded) {
      logger.warn({ tenantSlug: tenant.slug }, 'Tenant media storage quota exceeded, sending text only');
      await sendTextDescriptionToChatwoot(tenant, conversationId, mediaInfo, messageType);
      return null;
    }
  } catch (err) {
    // Quota check failed — continue with download attempt (non-critical)
    logger.warn({ err, tenantSlug: tenant.slug }, 'Storage quota check failed, proceeding with download');
  }

  // Try to download and upload as attachment
  const downloaded = await downloadMedia(platform, mediaInfo, tenant);
  if (downloaded) {
    try {
      // Compress image before upload (graceful fallback to original on error)
      const processed = await compressImage(downloaded);

      const chatwootMsgId = await chatwootService.sendMessageWithAttachment({
        chatwootApiToken: tenant.chatwoot_api_token!,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId,
        content: buildMediaDescription(mediaInfo),
        messageType,
        attachment: {
          buffer: processed.buffer,
          fileName: processed.fileName,
          mimeType: processed.mimeType,
        },
      });

      // Extract scalar fields before fire-and-forget so the closure does not
      // retain a reference to the full `processed` object (and its large Buffer).
      const { fileSize, fileName, mimeType } = processed;

      if (chatwootMsgId) {
        mediaStorageService.logAttachment(
          tenant.id,
          tenant.chatwoot_account_id!,
          conversationId,
          chatwootMsgId,
          fileSize,
          fileName,
          mimeType
        ).catch(err => logger.warn({ err }, 'Failed to log media attachment'));
      }

      logger.info(
        { tenantSlug: tenant.slug, platform, mediaType: mediaInfo.type, fileSize },
        'Media attachment sent to Chatwoot'
      );

      return chatwootMsgId;
    } catch (err) {
      logger.warn(
        { err, tenantSlug: tenant.slug, platform },
        'Failed to upload attachment to Chatwoot, falling back to text'
      );
    }
  }

  // Fallback: send text description
  await sendTextDescriptionToChatwoot(tenant, conversationId, mediaInfo, messageType);
  return null;
}

async function sendTextDescriptionToChatwoot(
  tenant: Tenant,
  conversationId: number,
  mediaInfo: MediaInfo,
  messageType: 'incoming' | 'outgoing'
): Promise<void> {
  await chatwootService.sendMessage({
    chatwootApiToken: tenant.chatwoot_api_token!,
    chatwootAccountId: tenant.chatwoot_account_id!,
    conversationId,
    content: buildMediaDescription(mediaInfo),
    messageType,
  });
}

/**
 * Forward media to an existing Chatwoot conversation (for human_active/pending_human).
 */
async function forwardMediaToChatwoot(
  tenant: Tenant,
  conversation: Conversation,
  mediaInfo: MediaInfo,
  platform: 'viber' | 'telegram' | 'whatsapp' | 'web'
): Promise<void> {
  if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
    try {
      await sendMediaToChatwoot(
        tenant,
        conversation.chatwoot_conversation_id,
        mediaInfo,
        platform,
        'incoming'
      );
    } catch (err) {
      logger.warn(
        { err, tenantSlug: tenant.slug, conversationId: conversation.id },
        'Failed to forward media to Chatwoot conversation'
      );
    }
  }
}

export async function handleMediaMessage(
  tenant: Tenant,
  sender: PlatformSender,
  mediaInfo: MediaInfo,
  messageToken: string | null,
  messenger: PlatformMessenger
): Promise<void> {
  const conversation = await conversationService.getOrCreate(
    tenant.id,
    sender.platform,
    sender.userId,
    sender.userName,
    tenant.session_timeout_hours
  );

  // Log media message with metadata
  await conversationService.addMessage(
    conversation.id,
    'user',
    `[${mediaInfo.type}]`,
    messageToken,
    {
      media_type: mediaInfo.type,
      media_url: sanitizeMediaUrl(mediaInfo.url),
      file_name: mediaInfo.fileName ? sanitizeFileName(mediaInfo.fileName) : undefined,
      file_id: mediaInfo.fileId,
      media_id: mediaInfo.mediaId,
    }
  );

  // If conversation is already with a human agent, just forward media to Chatwoot
  if (conversation.conversation_status === 'human_active' || conversation.conversation_status === 'pending_human') {
    await forwardMediaToChatwoot(tenant, conversation, mediaInfo, sender.platform);
    logger.info(
      { tenantSlug: tenant.slug, platform: sender.platform, mediaType: mediaInfo.type, status: conversation.conversation_status },
      'Media message forwarded to existing Chatwoot conversation'
    );
    return;
  }

  if (tenant.auto_escalate_media) {
    // Auto-escalate: forward to Chatwoot agent
    if (tenant.chatwoot_api_token) {
      const chatwootConvId = await ensureChatwootConversation(tenant, conversation, sender);

      if (chatwootConvId) {
        // Send media to Chatwoot as incoming message (attachment or text fallback)
        await sendMediaToChatwoot(tenant, chatwootConvId, mediaInfo, sender.platform, 'incoming');

        await conversationService.setStatus(conversation.id, 'human_active');

        // Log escalation (fire-and-forget)
        escalationService.logEscalation({
          tenant_id: tenant.id,
          conversation_id: conversation.id,
          escalation_type: 'media_escalation',
          reason: `Media message received: ${mediaInfo.type}`,
          user_message: `[${mediaInfo.type}]`,
        }).catch(err => logger.error({ err }, 'Failed to log media escalation'));

        await messenger.sendTextMessage(tenant, sender.userId, DEFAULT_ESCALATION_MSG);
        await conversationService.addMessage(conversation.id, 'assistant', DEFAULT_ESCALATION_MSG);

        // Send bot response to Chatwoot so agent sees what user was told
        await chatwootService.sendMessage({
          chatwootApiToken: tenant.chatwoot_api_token!,
          chatwootAccountId: tenant.chatwoot_account_id!,
          conversationId: chatwootConvId,
          content: `[AI Bot] ${DEFAULT_ESCALATION_MSG}`,
          messageType: 'outgoing',
        });

        logger.info(
          { tenantSlug: tenant.slug, platform: sender.platform, mediaType: mediaInfo.type },
          'Media message escalated to Chatwoot'
        );
        return;
      }

      // ensureChatwootConversation returned null — Chatwoot API error
      logger.warn(
        { tenantSlug: tenant.slug, platform: sender.platform },
        'Failed to create Chatwoot conversation for media escalation, sending fallback'
      );
    }

    // auto_escalate_media=true but no Chatwoot or Chatwoot failed → send fallback message
    const fallbackMsg = tenant.media_response_message || DEFAULT_MEDIA_RESPONSE;
    await messenger.sendTextMessage(tenant, sender.userId, fallbackMsg);
    await conversationService.addMessage(conversation.id, 'assistant', fallbackMsg);
  } else {
    // auto_escalate_media=false → send "not supported" message
    const responseMsg = tenant.media_response_message || DEFAULT_MEDIA_RESPONSE;
    await messenger.sendTextMessage(tenant, sender.userId, responseMsg);
    await conversationService.addMessage(conversation.id, 'assistant', responseMsg);
  }

  logger.info(
    { tenantSlug: tenant.slug, platform: sender.platform, mediaType: mediaInfo.type },
    'Media message handled'
  );
}
