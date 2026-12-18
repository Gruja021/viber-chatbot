import { mediaStorageRepository } from '../media-storage.repository';
import { pool } from '../../../config/database';

const mockQuery = pool.query as jest.Mock;

describe('mediaStorageRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getUsagePerTenant', () => {
    it('returns tenant usage with used_bytes converted from string to number', async () => {
      mockQuery.mockResolvedValue({
        rows: [
          {
            tenant_id: 't-1',
            slug: 'firma-a',
            firm_name: 'Firma A',
            media_storage_quota_mb: 500,
            used_bytes: '256901120', // ~245 MB as string from PostgreSQL
          },
          {
            tenant_id: 't-2',
            slug: 'firma-b',
            firm_name: 'Firma B',
            media_storage_quota_mb: null,
            used_bytes: '0',
          },
        ],
      });

      const result = await mediaStorageRepository.getUsagePerTenant();

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        tenant_id: 't-1',
        slug: 'firma-a',
        firm_name: 'Firma A',
        media_storage_quota_mb: 500,
        used_bytes: 256901120,
      });
      expect(typeof result[0].used_bytes).toBe('number');
      expect(result[1].used_bytes).toBe(0);
      expect(result[1].media_storage_quota_mb).toBeNull();
    });

    it('returns empty array when no tenants', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await mediaStorageRepository.getUsagePerTenant();
      expect(result).toEqual([]);
    });

    it('executes correct SQL with JOIN', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      await mediaStorageRepository.getUsagePerTenant();

      expect(mockQuery).toHaveBeenCalledTimes(1);
      const sql = mockQuery.mock.calls[0][0] as string;
      expect(sql).toContain('LEFT JOIN media_attachments');
      expect(sql).toContain('GROUP BY t.id');
      expect(sql).toContain('ORDER BY used_bytes DESC');
    });
  });

  describe('getTenantAttachmentCount', () => {
    it('returns count as number', async () => {
      mockQuery.mockResolvedValue({ rows: [{ count: '156' }] });

      const result = await mediaStorageRepository.getTenantAttachmentCount('t-1');

      expect(result).toBe(156);
      expect(typeof result).toBe('number');
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT COUNT(*) AS count FROM media_attachments WHERE tenant_id = $1',
        ['t-1']
      );
    });

    it('returns 0 when no attachments', async () => {
      mockQuery.mockResolvedValue({ rows: [{ count: '0' }] });

      const result = await mediaStorageRepository.getTenantAttachmentCount('t-1');
      expect(result).toBe(0);
    });

    it('returns 0 when rows are empty', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await mediaStorageRepository.getTenantAttachmentCount('t-1');
      expect(result).toBe(0);
    });
  });

  describe('getTenantUsageBytes', () => {
    it('returns sum as number from string', async () => {
      mockQuery.mockResolvedValue({ rows: [{ total: '1073741824' }] });

      const result = await mediaStorageRepository.getTenantUsageBytes('t-1');

      expect(result).toBe(1073741824); // 1 GB
      expect(typeof result).toBe('number');
    });

    it('returns 0 when SUM is null (no attachments)', async () => {
      mockQuery.mockResolvedValue({ rows: [{ total: null }] });

      const result = await mediaStorageRepository.getTenantUsageBytes('t-1');
      expect(result).toBe(0);
    });

    it('returns 0 when rows are empty', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await mediaStorageRepository.getTenantUsageBytes('t-1');
      expect(result).toBe(0);
    });
  });

  describe('getTotalUsageBytes', () => {
    it('returns total as number', async () => {
      mockQuery.mockResolvedValue({ rows: [{ total: '5368709120' }] });

      const result = await mediaStorageRepository.getTotalUsageBytes();
      expect(result).toBe(5368709120); // 5 GB
    });

    it('returns 0 when no attachments globally', async () => {
      mockQuery.mockResolvedValue({ rows: [{ total: null }] });

      const result = await mediaStorageRepository.getTotalUsageBytes();
      expect(result).toBe(0);
    });
  });

  describe('getTenantsOrderedByUsage', () => {
    it('converts total_bytes from string to number', async () => {
      mockQuery.mockResolvedValue({
        rows: [
          { tenant_id: 't-1', total_bytes: '500000000' },
          { tenant_id: 't-2', total_bytes: '100000000' },
        ],
      });

      const result = await mediaStorageRepository.getTenantsOrderedByUsage();

      expect(result).toEqual([
        { tenant_id: 't-1', total_bytes: 500000000 },
        { tenant_id: 't-2', total_bytes: 100000000 },
      ]);
      expect(typeof result[0].total_bytes).toBe('number');
    });

    it('returns empty array when no data', async () => {
      mockQuery.mockResolvedValue({ rows: [] });

      const result = await mediaStorageRepository.getTenantsOrderedByUsage();
      expect(result).toEqual([]);
    });
  });
});
