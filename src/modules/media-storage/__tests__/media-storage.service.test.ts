import { mediaStorageService } from '../media-storage.service';
import { mediaStorageRepository } from '../media-storage.repository';
import { chatwootService } from '../../chatwoot/chatwoot.service';
import { tenantRepository } from '../../tenant/tenant.repository';

jest.mock('../media-storage.repository');
jest.mock('../../chatwoot/chatwoot.service');
jest.mock('../../tenant/tenant.repository');

const mockRepo = mediaStorageRepository as jest.Mocked<typeof mediaStorageRepository>;
const mockChatwoot = chatwootService as jest.Mocked<typeof chatwootService>;
const mockTenantRepo = tenantRepository as jest.Mocked<typeof tenantRepository>;

const makeTenant = (overrides: any = {}) => ({
  id: 't-1',
  slug: 'test-tenant',
  media_storage_quota_mb: 100,
  chatwoot_api_token: 'cw-token',
  chatwoot_account_id: 1,
  ...overrides,
});

const makeAttachment = (overrides: any = {}) => ({
  id: 'att-1',
  tenant_id: 't-1',
  chatwoot_account_id: 1,
  chatwoot_conversation_id: 10,
  chatwoot_message_id: 100,
  file_size_bytes: 1024 * 1024, // 1 MB
  file_name: 'photo.jpg',
  mime_type: 'image/jpeg',
  created_at: new Date(),
  ...overrides,
});

describe('media-storage.service', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('isQuotaExceeded', () => {
    it('returns false when usage is below quota', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant() as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(50 * 1024 * 1024); // 50 MB

      const result = await mediaStorageService.isQuotaExceeded('t-1');
      expect(result).toBe(false);
    });

    it('returns true when usage equals quota', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant() as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(100 * 1024 * 1024); // 100 MB

      const result = await mediaStorageService.isQuotaExceeded('t-1');
      expect(result).toBe(true);
    });

    it('returns true when usage exceeds quota', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant() as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(150 * 1024 * 1024); // 150 MB

      const result = await mediaStorageService.isQuotaExceeded('t-1');
      expect(result).toBe(true);
    });

    it('returns false when quota is null (unlimited)', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: null }) as any);

      const result = await mediaStorageService.isQuotaExceeded('t-1');
      expect(result).toBe(false);
    });

    it('returns false when tenant not found', async () => {
      mockTenantRepo.findById.mockResolvedValue(null);

      const result = await mediaStorageService.isQuotaExceeded('nonexistent');
      expect(result).toBe(false);
    });

    it('returns false on error', async () => {
      mockTenantRepo.findById.mockRejectedValue(new Error('DB error'));

      const result = await mediaStorageService.isQuotaExceeded('t-1');
      expect(result).toBe(false);
    });
  });

  describe('isGlobalLimitExceeded', () => {
    it('returns false when below global limit', async () => {
      mockRepo.getTotalUsageBytes.mockResolvedValue(500 * 1024 * 1024); // 500 MB

      const result = await mediaStorageService.isGlobalLimitExceeded();
      expect(result).toBe(false);
    });

    it('returns false on error', async () => {
      mockRepo.getTotalUsageBytes.mockRejectedValue(new Error('DB error'));

      const result = await mediaStorageService.isGlobalLimitExceeded();
      expect(result).toBe(false);
    });
  });

  describe('checkAndCleanupTenant', () => {
    it('does nothing when usage is below quota', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant() as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(50 * 1024 * 1024);

      const deleted = await mediaStorageService.checkAndCleanupTenant('t-1');
      expect(deleted).toBe(0);
      expect(mockRepo.getOldestAttachments).not.toHaveBeenCalled();
    });

    it('does nothing when quota is null', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: null }) as any);

      const deleted = await mediaStorageService.checkAndCleanupTenant('t-1');
      expect(deleted).toBe(0);
    });

    it('deletes oldest attachments when over quota', async () => {
      const quotaMb = 10;
      const quotaBytes = quotaMb * 1024 * 1024;
      const targetBytes = quotaBytes * 0.8;

      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: quotaMb }) as any);
      // Currently at 10 MB (at quota)
      mockRepo.getTenantUsageBytes.mockResolvedValue(quotaBytes);
      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'att-1', file_size_bytes: 2 * 1024 * 1024 }),
        makeAttachment({ id: 'att-2', file_size_bytes: 2 * 1024 * 1024 }),
      ]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.checkAndCleanupTenant('t-1');
      expect(deleted).toBeGreaterThan(0);
      expect(mockChatwoot.deleteMessage).toHaveBeenCalled();
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalled();
    });

    it('applies hysteresis — cleans to 80% of quota', async () => {
      const quotaMb = 10;
      const quotaBytes = quotaMb * 1024 * 1024; // 10 MB
      // Target = 8 MB, usage = 10 MB, need to delete 2 MB
      const att1 = makeAttachment({ id: 'att-1', file_size_bytes: 1 * 1024 * 1024 }); // 1 MB
      const att2 = makeAttachment({ id: 'att-2', file_size_bytes: 1 * 1024 * 1024 }); // 1 MB
      const att3 = makeAttachment({ id: 'att-3', file_size_bytes: 1 * 1024 * 1024 }); // 1 MB

      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: quotaMb }) as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(quotaBytes);
      mockRepo.getOldestAttachments.mockResolvedValue([att1, att2, att3]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.checkAndCleanupTenant('t-1');
      // Should delete at least 2 (to get from 10 MB to 8 MB = 80%)
      expect(deleted).toBeGreaterThanOrEqual(2);
    });

    it('skips Chatwoot delete when no message ID', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: 10 }) as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(10 * 1024 * 1024);
      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'att-1', chatwoot_message_id: null, file_size_bytes: 3 * 1024 * 1024 }),
      ]);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      await mediaStorageService.checkAndCleanupTenant('t-1');
      expect(mockChatwoot.deleteMessage).not.toHaveBeenCalled();
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalledWith('att-1');
    });

    it('skips Chatwoot delete when tenant has no chatwoot_api_token', async () => {
      mockTenantRepo.findById.mockResolvedValue(
        makeTenant({ media_storage_quota_mb: 10, chatwoot_api_token: null }) as any
      );
      mockRepo.getTenantUsageBytes.mockResolvedValue(10 * 1024 * 1024);
      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'att-1', chatwoot_message_id: 100, file_size_bytes: 3 * 1024 * 1024 }),
      ]);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      await mediaStorageService.checkAndCleanupTenant('t-1');
      expect(mockChatwoot.deleteMessage).not.toHaveBeenCalled();
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalledWith('att-1');
    });

    it('stops deleting once usage drops below target', async () => {
      const quotaMb = 10;
      const quotaBytes = quotaMb * 1024 * 1024;
      // 10 MB usage, target 8 MB, first attachment is 3 MB → drops to 7 MB → stop
      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: quotaMb }) as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(quotaBytes);
      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'att-1', file_size_bytes: 3 * 1024 * 1024 }),
        makeAttachment({ id: 'att-2', file_size_bytes: 3 * 1024 * 1024 }),
      ]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.checkAndCleanupTenant('t-1');
      // Should delete only 1 (3 MB brings 10 MB → 7 MB, below 8 MB target)
      expect(deleted).toBe(1);
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalledTimes(1);
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalledWith('att-1');
    });

    it('handles empty oldest attachments list (stops gracefully)', async () => {
      mockTenantRepo.findById.mockResolvedValue(makeTenant({ media_storage_quota_mb: 10 }) as any);
      mockRepo.getTenantUsageBytes.mockResolvedValue(10 * 1024 * 1024);
      mockRepo.getOldestAttachments.mockResolvedValue([]);

      const deleted = await mediaStorageService.checkAndCleanupTenant('t-1');
      expect(deleted).toBe(0);
    });

    it('returns 0 when tenant not found', async () => {
      mockTenantRepo.findById.mockResolvedValue(null);

      const deleted = await mediaStorageService.checkAndCleanupTenant('nonexistent');
      expect(deleted).toBe(0);
    });
  });

  describe('globalCleanup', () => {
    it('does nothing when below global limit', async () => {
      mockRepo.getTotalUsageBytes.mockResolvedValue(100 * 1024 * 1024); // 100 MB

      const deleted = await mediaStorageService.globalCleanup();
      expect(deleted).toBe(0);
      expect(mockRepo.getTenantsOrderedByUsage).not.toHaveBeenCalled();
    });

    it('cleans when at global limit', async () => {
      // Default MEDIA_STORAGE_GLOBAL_LIMIT_MB=2000, so 2000 MB = limit
      mockRepo.getTotalUsageBytes.mockResolvedValue(2000 * 1024 * 1024);
      mockRepo.getTenantsOrderedByUsage.mockResolvedValue([
        { tenant_id: 't-1', total_bytes: 1500 * 1024 * 1024 },
      ]);
      mockTenantRepo.findById.mockResolvedValue(makeTenant() as any);
      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'att-1', file_size_bytes: 500 * 1024 * 1024 }),
        makeAttachment({ id: 'att-2', file_size_bytes: 500 * 1024 * 1024 }),
      ]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.globalCleanup();
      expect(deleted).toBeGreaterThan(0);
      expect(mockRepo.getTenantsOrderedByUsage).toHaveBeenCalled();
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalled();
    });

    it('processes tenants in usage order (highest first)', async () => {
      mockRepo.getTotalUsageBytes.mockResolvedValue(2100 * 1024 * 1024);
      mockRepo.getTenantsOrderedByUsage.mockResolvedValue([
        { tenant_id: 't-big', total_bytes: 1500 * 1024 * 1024 },
        { tenant_id: 't-small', total_bytes: 600 * 1024 * 1024 },
      ]);

      const bigTenant = makeTenant({ id: 't-big', slug: 'big-tenant' });
      const smallTenant = makeTenant({ id: 't-small', slug: 'small-tenant' });
      mockTenantRepo.findById
        .mockResolvedValueOnce(bigTenant as any)
        .mockResolvedValueOnce(smallTenant as any);

      // Big tenant has 20 attachments of 50 MB each — deleting first few should bring total below target
      mockRepo.getOldestAttachments
        .mockResolvedValueOnce([
          makeAttachment({ id: 'big-1', tenant_id: 't-big', file_size_bytes: 400 * 1024 * 1024 }),
          makeAttachment({ id: 'big-2', tenant_id: 't-big', file_size_bytes: 400 * 1024 * 1024 }),
        ]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.globalCleanup();
      expect(deleted).toBeGreaterThan(0);
      // Should process big tenant first
      expect(mockTenantRepo.findById).toHaveBeenCalledWith('t-big');
    });

    it('skips tenants not found in DB during cleanup', async () => {
      mockRepo.getTotalUsageBytes.mockResolvedValue(2100 * 1024 * 1024);
      mockRepo.getTenantsOrderedByUsage.mockResolvedValue([
        { tenant_id: 't-deleted', total_bytes: 1500 * 1024 * 1024 },
        { tenant_id: 't-valid', total_bytes: 600 * 1024 * 1024 },
      ]);
      mockTenantRepo.findById
        .mockResolvedValueOnce(null) // t-deleted not found
        .mockResolvedValueOnce(makeTenant({ id: 't-valid' }) as any);

      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'v-1', file_size_bytes: 800 * 1024 * 1024 }),
      ]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.globalCleanup();
      // Should have skipped deleted tenant and cleaned valid one
      expect(mockRepo.getOldestAttachments).toHaveBeenCalledWith('t-valid', 20);
    });

    it('stops once total usage drops below 70% target', async () => {
      // 2100 MB total, target = 2000*0.7 = 1400 MB, need to delete 700 MB
      mockRepo.getTotalUsageBytes.mockResolvedValue(2100 * 1024 * 1024);
      mockRepo.getTenantsOrderedByUsage.mockResolvedValue([
        { tenant_id: 't-1', total_bytes: 2100 * 1024 * 1024 },
      ]);
      mockTenantRepo.findById.mockResolvedValue(makeTenant() as any);

      // Two attachments: first 800 MB brings total to 1300 MB (below 1400 target) → should stop after first
      mockRepo.getOldestAttachments.mockResolvedValue([
        makeAttachment({ id: 'att-1', file_size_bytes: 800 * 1024 * 1024 }),
        makeAttachment({ id: 'att-2', file_size_bytes: 800 * 1024 * 1024 }),
      ]);
      mockChatwoot.deleteMessage.mockResolvedValue(undefined);
      mockRepo.deleteAttachmentRecord.mockResolvedValue(undefined);

      const deleted = await mediaStorageService.globalCleanup();
      expect(deleted).toBe(1);
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalledTimes(1);
      expect(mockRepo.deleteAttachmentRecord).toHaveBeenCalledWith('att-1');
    });
  });

  describe('isGlobalLimitExceeded — additional cases', () => {
    it('returns true when at exactly global limit', async () => {
      mockRepo.getTotalUsageBytes.mockResolvedValue(2000 * 1024 * 1024);

      const result = await mediaStorageService.isGlobalLimitExceeded();
      expect(result).toBe(true);
    });

    it('returns true when above global limit', async () => {
      mockRepo.getTotalUsageBytes.mockResolvedValue(2500 * 1024 * 1024);

      const result = await mediaStorageService.isGlobalLimitExceeded();
      expect(result).toBe(true);
    });
  });

  describe('logAttachment', () => {
    it('delegates to repository', async () => {
      mockRepo.logAttachment.mockResolvedValue(makeAttachment() as any);

      await mediaStorageService.logAttachment('t-1', 1, 10, 100, 1024, 'file.jpg', 'image/jpeg');
      expect(mockRepo.logAttachment).toHaveBeenCalledWith('t-1', 1, 10, 100, 1024, 'file.jpg', 'image/jpeg');
    });
  });
});
