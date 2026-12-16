import { logger } from '../../config/logger';
import { conversationService } from '../conversation/conversation.service';
import { chatwootService } from '../chatwoot/chatwoot.service';
import { escalationService } from '../escalation/escalation.service';
import { ensureChatwootConversation } from './message-handler';
import { PlatformSender, PlatformMessenger } from '../../types/platform';
import { MediaInfo } from '../../types/media';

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
 * Strip HTML tags and truncate to prevent injection via user-controlled file names.
 */
function sanitizeFileName(name: string): string {
  const stripped = name.replace(/<[^>]*>/g, '').trim();
  return stripped.length > 200 ? stripped.slice(0, 200) + '…' : stripped;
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
 * Forward media description to an existing Chatwoot conversation (for human_active/pending_human).
 */
async function forwardMediaToChatwoot(
  tenant: any,
  conversation: any,
  mediaInfo: MediaInfo
): Promise<void> {
  if (tenant.chatwoot_api_token && conversation.chatwoot_conversation_id) {
    try {
      await chatwootService.sendMessage({
        chatwootApiToken: tenant.chatwoot_api_token,
        chatwootAccountId: tenant.chatwoot_account_id!,
        conversationId: conversation.chatwoot_conversation_id,
        content: buildMediaDescription(mediaInfo),
        messageType: 'incoming',
      });
    } catch (err) {
      logger.warn(
        { err, tenantSlug: tenant.slug, conversationId: conversation.id },
        'Failed to forward media to Chatwoot conversation'
      );
    }
  }
}

export async function handleMediaMessage(
  tenant: any,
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
    await forwardMediaToChatwoot(tenant, conversation, mediaInfo);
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
        // Send media description to Chatwoot as incoming message
        await chatwootService.sendMessage({
          chatwootApiToken: tenant.chatwoot_api_token,
          chatwootAccountId: tenant.chatwoot_account_id!,
          conversationId: chatwootConvId,
          content: buildMediaDescription(mediaInfo),
          messageType: 'incoming',
        });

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
          chatwootApiToken: tenant.chatwoot_api_token,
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
