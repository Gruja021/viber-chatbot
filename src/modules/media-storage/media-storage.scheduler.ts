import { logger } from '../../config/logger';
import { mediaStorageService } from './media-storage.service';
import { mediaStorageRepository } from './media-storage.repository';
import { tenantRepository } from '../tenant/tenant.repository';

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const TARGET_HOUR_UTC = 4; // 4 AM UTC (30 min after data-retention at 3 AM)

let intervalId: ReturnType<typeof setInterval> | null = null;
let isRunning = false;
let lastRunDate: string | null = null;

async function tick(): Promise<void> {
  const now = new Date();
  if (now.getUTCHours() !== TARGET_HOUR_UTC) return;

  // Prevent double-run on the same calendar day (e.g. if the interval fires
  // twice within the same 4 AM UTC hour due to timing jitter).
  const today = now.toISOString().slice(0, 10);
  if (today === lastRunDate) return;

  if (isRunning) {
    logger.warn('Media storage cleanup already running, skipping');
    return;
  }

  isRunning = true;
  try {
    // Global cleanup first
    await mediaStorageService.globalCleanup();

    // Per-tenant cleanup
    const tenants = await tenantRepository.findAll();
    for (const tenant of tenants) {
      if (tenant.media_storage_quota_mb !== null) {
        try {
          await mediaStorageService.checkAndCleanupTenant(tenant.id);
        } catch (err) {
          logger.error({ err, tenantId: tenant.id }, 'Media storage cleanup failed for tenant');
        }
      }
    }

    logger.info('Media storage scheduler run completed');
  } catch (err) {
    logger.error({ err }, 'Media storage scheduler failed');
  } finally {
    lastRunDate = today;
    isRunning = false;
  }
}

export function startMediaStorageScheduler(): void {
  if (intervalId) return;
  intervalId = setInterval(tick, CHECK_INTERVAL_MS);
  logger.info('Media storage scheduler started');
}

export function stopMediaStorageScheduler(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    logger.info('Media storage scheduler stopped');
  }
  lastRunDate = null;
}

/** Exposed for testing only. */
export function _resetLastRunDate(): void {
  lastRunDate = null;
}
