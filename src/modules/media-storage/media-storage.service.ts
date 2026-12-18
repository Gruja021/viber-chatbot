import { logger } from '../../config/logger';
import { mediaStorageRepository } from './media-storage.repository';
import { chatwootService } from '../chatwoot/chatwoot.service';
import { tenantRepository } from '../tenant/tenant.repository';

// Parsed at module load time — changing the env var requires a process restart.
const GLOBAL_LIMIT_MB = parseInt(process.env.MEDIA_STORAGE_GLOBAL_LIMIT_MB || '2000', 10);
const GLOBAL_LIMIT_BYTES = GLOBAL_LIMIT_MB * 1024 * 1024;

// Hysteresis: clean up to 80% for per-tenant, 70% for global
const TENANT_CLEANUP_TARGET = 0.8;
const GLOBAL_CLEANUP_TARGET = 0.7;

export const mediaStorageService = {
  async logAttachment(
    tenantId: string,
    chatwootAccountId: number,
    chatwootConversationId: number,
    chatwootMessageId: number | null,
    fileSizeBytes: number,
    fileName: string | null,
    mimeType: string | null
  ): Promise<void> {
    await mediaStorageRepository.logAttachment(
      tenantId, chatwootAccountId, chatwootConversationId,
      chatwootMessageId, fileSizeBytes, fileName, mimeType
    );
  },

  async isQuotaExceeded(tenantId: string): Promise<boolean> {
    try {
      const tenant = await tenantRepository.findById(tenantId);
      if (!tenant || tenant.media_storage_quota_mb === null) return false;

      const usageBytes = await mediaStorageRepository.getTenantUsageBytes(tenantId);
      const quotaBytes = tenant.media_storage_quota_mb * 1024 * 1024;
      return usageBytes >= quotaBytes;
    } catch (err) {
      logger.warn({ err, tenantId }, 'Failed to check tenant media quota');
      return false;
    }
  },

  async isGlobalLimitExceeded(): Promise<boolean> {
    try {
      const totalBytes = await mediaStorageRepository.getTotalUsageBytes();
      return totalBytes >= GLOBAL_LIMIT_BYTES;
    } catch (err) {
      logger.warn({ err }, 'Failed to check global media storage limit');
      return false;
    }
  },

  /**
   * Clean up oldest attachments for a tenant until usage drops below the hysteresis target.
   *
   * NOTE: `usageBytes` is read once from the DB then decremented in-memory as records are
   * deleted. This avoids an extra query per iteration and is an acceptable trade-off for a
   * daily batch job — the worst case is slightly over- or under-deleting by the size of
   * any concurrent uploads, which self-corrects on the next run.
   */
  async checkAndCleanupTenant(tenantId: string): Promise<number> {
    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant || tenant.media_storage_quota_mb === null) return 0;

    const quotaBytes = tenant.media_storage_quota_mb * 1024 * 1024;
    let usageBytes = await mediaStorageRepository.getTenantUsageBytes(tenantId);

    if (usageBytes < quotaBytes) return 0;

    const targetBytes = quotaBytes * TENANT_CLEANUP_TARGET;
    let deletedCount = 0;

    while (usageBytes > targetBytes) {
      const oldest = await mediaStorageRepository.getOldestAttachments(tenantId, 10);
      if (oldest.length === 0) break;

      for (const attachment of oldest) {
        if (usageBytes <= targetBytes) break;

        // Best-effort Chatwoot deletion — if it fails the local record is still removed so
        // cleanup can progress. Chatwoot independently purges attachments when conversations
        // are resolved/deleted, so orphaned remote files are eventually cleaned up.
        if (attachment.chatwoot_message_id && tenant.chatwoot_api_token) {
          await chatwootService.deleteMessage({
            chatwootApiToken: tenant.chatwoot_api_token,
            chatwootAccountId: attachment.chatwoot_account_id,
            conversationId: attachment.chatwoot_conversation_id,
            messageId: attachment.chatwoot_message_id,
          });
        }

        await mediaStorageRepository.deleteAttachmentRecord(attachment.id);
        usageBytes -= attachment.file_size_bytes;
        deletedCount++;
      }
    }

    if (deletedCount > 0) {
      logger.info(
        { tenantId, tenantSlug: tenant.slug, deletedCount, usageBytes, quotaBytes },
        'Media storage cleanup completed for tenant'
      );
    }

    return deletedCount;
  },

  /**
   * Aggressive cross-tenant cleanup when total storage exceeds the global limit.
   *
   * Same in-memory decrement approach as `checkAndCleanupTenant` — see note there.
   */
  async globalCleanup(): Promise<number> {
    let totalBytes = await mediaStorageRepository.getTotalUsageBytes();
    if (totalBytes < GLOBAL_LIMIT_BYTES) return 0;

    const targetBytes = GLOBAL_LIMIT_BYTES * GLOBAL_CLEANUP_TARGET;
    let totalDeleted = 0;

    logger.warn(
      { totalBytes, globalLimitBytes: GLOBAL_LIMIT_BYTES },
      'Global storage limit reached, aggressive cleanup triggered'
    );

    const tenantsByUsage = await mediaStorageRepository.getTenantsOrderedByUsage();

    for (const { tenant_id } of tenantsByUsage) {
      if (totalBytes <= targetBytes) break;

      const tenant = await tenantRepository.findById(tenant_id);
      if (!tenant) continue;

      const oldest = await mediaStorageRepository.getOldestAttachments(tenant_id, 20);
      for (const attachment of oldest) {
        if (totalBytes <= targetBytes) break;

        // Best-effort — see comment in checkAndCleanupTenant.
        if (attachment.chatwoot_message_id && tenant.chatwoot_api_token) {
          await chatwootService.deleteMessage({
            chatwootApiToken: tenant.chatwoot_api_token,
            chatwootAccountId: attachment.chatwoot_account_id,
            conversationId: attachment.chatwoot_conversation_id,
            messageId: attachment.chatwoot_message_id,
          });
        }

        await mediaStorageRepository.deleteAttachmentRecord(attachment.id);
        totalBytes -= attachment.file_size_bytes;
        totalDeleted++;
      }
    }

    if (totalDeleted > 0) {
      logger.info(
        { totalDeleted, remainingBytes: totalBytes },
        'Global media storage cleanup completed'
      );
    }

    return totalDeleted;
  },
};
