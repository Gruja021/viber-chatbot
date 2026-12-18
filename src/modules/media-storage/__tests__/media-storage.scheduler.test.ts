import { logger } from '../../../config/logger';
import { mediaStorageService } from '../media-storage.service';
import { tenantRepository } from '../../tenant/tenant.repository';
import { startMediaStorageScheduler, stopMediaStorageScheduler, _resetLastRunDate } from '../media-storage.scheduler';

jest.mock('../media-storage.service', () => ({
  mediaStorageService: {
    globalCleanup: jest.fn().mockResolvedValue(0),
    checkAndCleanupTenant: jest.fn().mockResolvedValue(0),
  },
}));

jest.mock('../media-storage.repository');

jest.mock('../../tenant/tenant.repository', () => ({
  tenantRepository: {
    findAll: jest.fn().mockResolvedValue([]),
  },
}));

const mockMediaStorage = mediaStorageService as jest.Mocked<typeof mediaStorageService>;
const mockTenantRepo = tenantRepository as jest.Mocked<typeof tenantRepository>;

async function flushPromises() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('media-storage.scheduler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    stopMediaStorageScheduler();
    _resetLastRunDate();
  });

  afterEach(() => {
    stopMediaStorageScheduler();
    jest.useRealTimers();
  });

  it('logs start message when started', () => {
    startMediaStorageScheduler();
    expect(logger.info).toHaveBeenCalledWith('Media storage scheduler started');
  });

  it('logs stop message when stopped', () => {
    startMediaStorageScheduler();
    jest.clearAllMocks();
    stopMediaStorageScheduler();
    expect(logger.info).toHaveBeenCalledWith('Media storage scheduler stopped');
  });

  it('does not start duplicate schedulers', () => {
    startMediaStorageScheduler();
    startMediaStorageScheduler(); // duplicate
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('does nothing when stopping without starting', () => {
    stopMediaStorageScheduler();
    expect(logger.info).not.toHaveBeenCalledWith('Media storage scheduler stopped');
  });

  it('can restart after stopping', () => {
    startMediaStorageScheduler();
    stopMediaStorageScheduler();
    jest.clearAllMocks();

    startMediaStorageScheduler();
    expect(logger.info).toHaveBeenCalledWith('Media storage scheduler started');
  });

  it('does not run cleanup outside 4 AM UTC', () => {
    jest.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    startMediaStorageScheduler();

    jest.advanceTimersByTime(60 * 60 * 1000);

    expect(mockMediaStorage.globalCleanup).not.toHaveBeenCalled();
  });

  it('runs cleanup at 4 AM UTC', () => {
    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();

    jest.advanceTimersByTime(60 * 60 * 1000);

    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);
  });

  it('runs globalCleanup before per-tenant cleanup', async () => {
    const callOrder: string[] = [];
    mockMediaStorage.globalCleanup.mockImplementation(async () => {
      callOrder.push('global');
      return 0;
    });
    mockTenantRepo.findAll.mockResolvedValue([
      { id: 't-1', media_storage_quota_mb: 100 } as any,
    ]);
    mockMediaStorage.checkAndCleanupTenant.mockImplementation(async () => {
      callOrder.push('tenant');
      return 0;
    });

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    expect(callOrder[0]).toBe('global');
    expect(callOrder[1]).toBe('tenant');
  });

  it('calls checkAndCleanupTenant for tenants with quota', async () => {
    mockTenantRepo.findAll.mockResolvedValue([
      { id: 't-1', media_storage_quota_mb: 100 } as any,
      { id: 't-2', media_storage_quota_mb: 50 } as any,
    ]);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    expect(mockMediaStorage.checkAndCleanupTenant).toHaveBeenCalledWith('t-1');
    expect(mockMediaStorage.checkAndCleanupTenant).toHaveBeenCalledWith('t-2');
  });

  it('skips tenants with null quota', async () => {
    mockTenantRepo.findAll.mockResolvedValue([
      { id: 't-1', media_storage_quota_mb: null } as any,
      { id: 't-2', media_storage_quota_mb: 100 } as any,
    ]);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    expect(mockMediaStorage.checkAndCleanupTenant).not.toHaveBeenCalledWith('t-1');
    expect(mockMediaStorage.checkAndCleanupTenant).toHaveBeenCalledWith('t-2');
  });

  it('handles per-tenant cleanup error without stopping other tenants', async () => {
    mockTenantRepo.findAll.mockResolvedValue([
      { id: 't-1', media_storage_quota_mb: 100 } as any,
      { id: 't-2', media_storage_quota_mb: 50 } as any,
    ]);
    mockMediaStorage.checkAndCleanupTenant
      .mockRejectedValueOnce(new Error('DB error for t-1'))
      .mockResolvedValueOnce(0);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    expect(mockMediaStorage.checkAndCleanupTenant).toHaveBeenCalledWith('t-1');
    expect(mockMediaStorage.checkAndCleanupTenant).toHaveBeenCalledWith('t-2');
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't-1' }),
      'Media storage cleanup failed for tenant'
    );
  });

  it('handles globalCleanup error gracefully', async () => {
    const error = new Error('Global cleanup failed');
    mockMediaStorage.globalCleanup.mockRejectedValueOnce(error);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    expect(logger.error).toHaveBeenCalledWith({ err: error }, 'Media storage scheduler failed');
  });

  it('skips if cleanup is already running', async () => {
    let resolveCleanup: () => void;
    const cleanupPromise = new Promise<number>(resolve => { resolveCleanup = () => resolve(0); });
    mockMediaStorage.globalCleanup.mockReturnValueOnce(cleanupPromise);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);

    // Second tick while first is still running
    jest.setSystemTime(new Date('2026-12-19T03:00:00Z'));
    jest.advanceTimersByTime(60 * 60 * 1000);

    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith('Media storage cleanup already running, skipping');

    resolveCleanup!();
    await flushPromises();
  });

  it('resets isRunning after successful cleanup allowing next run', async () => {
    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();

    jest.advanceTimersByTime(60 * 60 * 1000);
    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);
    await flushPromises();

    jest.setSystemTime(new Date('2026-12-19T03:00:00Z'));
    jest.advanceTimersByTime(60 * 60 * 1000);
    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(2);
  });

  it('resets isRunning after failed cleanup allowing next run', async () => {
    mockMediaStorage.globalCleanup
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValueOnce(0);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    jest.setSystemTime(new Date('2026-12-19T03:00:00Z'));
    jest.advanceTimersByTime(60 * 60 * 1000);

    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(2);
  });

  it('does not run twice on the same calendar day', async () => {
    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();

    // First tick at 4 AM
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();
    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);

    // Still the same day — advance to hit 4 AM window again (timer jitter)
    jest.setSystemTime(new Date('2026-12-18T03:30:00Z'));
    jest.advanceTimersByTime(60 * 60 * 1000); // now 04:30 — still hour 4
    await flushPromises();

    // Should NOT run again on the same date
    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);
  });

  it('does not run when multiple hours pass without hitting 4 AM', () => {
    jest.setSystemTime(new Date('2026-12-18T05:00:00Z'));
    startMediaStorageScheduler();

    for (let i = 0; i < 5; i++) {
      jest.advanceTimersByTime(60 * 60 * 1000);
    }

    expect(mockMediaStorage.globalCleanup).not.toHaveBeenCalled();
  });

  it('works with zero tenants', async () => {
    mockTenantRepo.findAll.mockResolvedValue([]);

    jest.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    startMediaStorageScheduler();
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flushPromises();

    expect(mockMediaStorage.globalCleanup).toHaveBeenCalledTimes(1);
    expect(mockMediaStorage.checkAndCleanupTenant).not.toHaveBeenCalled();
  });
});
