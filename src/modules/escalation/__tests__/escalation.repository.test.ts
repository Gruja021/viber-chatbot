import { escalationRepository } from '../escalation.repository';
import { pool } from '../../../config/database';

jest.mock('../../../config/database', () => ({
  pool: { query: jest.fn() },
}));

const mockPool = pool as jest.Mocked<typeof pool>;

describe('escalationRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('inserts escalation and returns it', async () => {
      const mockEscalation = {
        id: 'e-1',
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'ai_escalation',
        reason: 'Cannot answer',
        user_message: 'What is your return policy?',
        resolved: false,
        resolved_at: null,
        knowledge_base_entry_id: null,
        created_at: new Date(),
      };
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEscalation] });

      const result = await escalationRepository.create({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'ai_escalation',
        reason: 'Cannot answer',
        user_message: 'What is your return policy?',
      });

      expect(result).toEqual(mockEscalation);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO escalations'),
        ['t-1', 'conv-1', 'ai_escalation', 'Cannot answer', 'What is your return policy?']
      );
    });

    it('sets user_message to null when not provided', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.create({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'handover_keyword',
        reason: 'Keyword match',
      });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'conv-1', 'handover_keyword', 'Keyword match', null]
      );
    });

    it('sets user_message to null when explicitly undefined', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.create({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'credit_limit',
        reason: 'No credits',
        user_message: undefined,
      });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'conv-1', 'credit_limit', 'No credits', null]
      );
    });

    it('sets user_message to empty string when explicitly empty', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.create({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'off_hours',
        reason: 'Outside hours',
        user_message: '',
      });

      // empty string is falsy → becomes null
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'conv-1', 'off_hours', 'Outside hours', null]
      );
    });

    it('handles all 4 escalation types', async () => {
      const types = ['ai_escalation', 'credit_limit', 'handover_keyword', 'off_hours'] as const;
      for (const type of types) {
        (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1', escalation_type: type }] });
        const result = await escalationRepository.create({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: type,
          reason: `Reason for ${type}`,
        });
        expect(result.escalation_type).toBe(type);
      }
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('DB connection failed'));

      await expect(
        escalationRepository.create({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: 'ai_escalation',
          reason: 'test',
        })
      ).rejects.toThrow('DB connection failed');
    });
  });

  describe('findByTenantId', () => {
    it('returns escalations for tenant', async () => {
      const mockRows = [{ id: 'e-1' }, { id: 'e-2' }];
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: mockRows });

      const result = await escalationRepository.findByTenantId('t-1');

      expect(result).toHaveLength(2);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id = $1'),
        ['t-1', 50, 0]
      );
    });

    it('filters by resolved=false', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { resolved: false });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('resolved = $2'),
        ['t-1', false, 50, 0]
      );
    });

    it('filters by resolved=true', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { resolved: true });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('resolved = $2'),
        ['t-1', true, 50, 0]
      );
    });

    it('applies pagination', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { limit: 10, offset: 20 });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 10, 20]
      );
    });

    it('combines resolved filter with custom pagination', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { resolved: false, limit: 25, offset: 50 });

      // With resolved filter: params are [tenantId, resolved, limit, offset]
      // The SQL should use $2 for resolved, $3 for LIMIT, $4 for OFFSET
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('resolved = $2'),
        ['t-1', false, 25, 50]
      );
      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('LIMIT $3');
      expect(query).toContain('OFFSET $4');
    });

    it('defaults limit to 50 and offset to 0 when not provided', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', {});

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 50, 0]
      );
    });

    it('returns empty array when no escalations found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await escalationRepository.findByTenantId('nonexistent-tenant');
      expect(result).toEqual([]);
    });

    it('orders by created_at DESC', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('ORDER BY created_at DESC');
    });

    it('filters by types array', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { types: ['ai_escalation', 'off_hours'] });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('escalation_type = ANY($2)');
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', ['ai_escalation', 'off_hours'], 50, 0]
      );
    });

    it('combines resolved filter with types filter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { resolved: false, types: ['ai_escalation'] });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('resolved = $2');
      expect(query).toContain('escalation_type = ANY($3)');
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', false, ['ai_escalation'], 50, 0]
      );
    });

    it('combines resolved, types, and custom pagination with correct param indices', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', {
        resolved: false,
        types: ['ai_escalation', 'off_hours'],
        limit: 25,
        offset: 50,
      });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('resolved = $2');
      expect(query).toContain('escalation_type = ANY($3)');
      expect(query).toContain('LIMIT $4');
      expect(query).toContain('OFFSET $5');
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', false, ['ai_escalation', 'off_hours'], 25, 50]
      );
    });

    it('ignores empty types array', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findByTenantId('t-1', { types: [] });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).not.toContain('escalation_type');
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 50, 0]
      );
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('timeout'));

      await expect(escalationRepository.findByTenantId('t-1')).rejects.toThrow('timeout');
    });
  });

  describe('findById', () => {
    it('returns escalation when found', async () => {
      const mock = { id: 'e-1', tenant_id: 't-1' };
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mock] });

      const result = await escalationRepository.findById('e-1');
      expect(result).toEqual(mock);
    });

    it('returns null when not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await escalationRepository.findById('missing');
      expect(result).toBeNull();
    });

    it('queries by id parameter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await escalationRepository.findById('specific-id');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE id = $1'),
        ['specific-id']
      );
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('connection lost'));

      await expect(escalationRepository.findById('e-1')).rejects.toThrow('connection lost');
    });
  });

  describe('markResolved', () => {
    it('marks escalation as resolved', async () => {
      const mock = { id: 'e-1', resolved: true, resolved_at: new Date() };
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mock] });

      const result = await escalationRepository.markResolved('e-1');

      expect(result?.resolved).toBe(true);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('resolved = true'),
        ['e-1', null]
      );
    });

    it('links knowledge base entry when provided', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.markResolved('e-1', 'kb-1');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['e-1', 'kb-1']
      );
    });

    it('returns null when not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await escalationRepository.markResolved('missing');
      expect(result).toBeNull();
    });

    it('sets resolved_at to NOW()', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.markResolved('e-1');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('resolved_at = NOW()');
    });

    it('uses COALESCE to preserve existing KB entry', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.markResolved('e-1');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('COALESCE($2, knowledge_base_entry_id)');
    });

    it('passes null for knowledgeBaseEntryId when undefined', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ id: 'e-1' }] });

      await escalationRepository.markResolved('e-1', undefined);

      expect(mockPool.query).toHaveBeenCalledWith(expect.any(String), ['e-1', null]);
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('update failed'));

      await expect(escalationRepository.markResolved('e-1')).rejects.toThrow('update failed');
    });
  });

  describe('deleteById', () => {
    it('returns true when escalation is deleted', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: 1 });

      const result = await escalationRepository.deleteById('e-1');

      expect(result).toBe(true);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM escalations WHERE id = $1'),
        ['e-1']
      );
    });

    it('returns false when escalation not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: 0 });

      const result = await escalationRepository.deleteById('missing');

      expect(result).toBe(false);
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('delete failed'));

      await expect(escalationRepository.deleteById('e-1')).rejects.toThrow('delete failed');
    });
  });

  describe('deleteResolved', () => {
    it('returns count of deleted resolved escalations', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: 5 });

      const result = await escalationRepository.deleteResolved('t-1');

      expect(result).toBe(5);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM escalations WHERE tenant_id = $1 AND resolved = true'),
        ['t-1']
      );
    });

    it('returns 0 when no resolved escalations exist', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: 0 });

      const result = await escalationRepository.deleteResolved('t-1');

      expect(result).toBe(0);
    });

    it('handles null rowCount gracefully', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: null });

      const result = await escalationRepository.deleteResolved('t-1');

      expect(result).toBe(0);
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('delete failed'));

      await expect(escalationRepository.deleteResolved('t-1')).rejects.toThrow('delete failed');
    });
  });

  describe('getStats', () => {
    it('returns aggregated stats', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '10' }] })
        .mockResolvedValueOnce({ rows: [{ count: '3' }] })
        .mockResolvedValueOnce({ rows: [{ escalation_type: 'ai_escalation', count: '7' }] })
        .mockResolvedValueOnce({ rows: [{ reason: 'Cannot answer', count: '5', escalation_type: 'ai_escalation' }] });

      const stats = await escalationRepository.getStats('t-1');

      expect(stats.total).toBe(10);
      expect(stats.unresolved).toBe(3);
      expect(stats.by_type).toHaveLength(1);
      expect(stats.by_type[0].count).toBe(7);
      expect(stats.top_reasons).toHaveLength(1);
      expect(stats.top_reasons[0].count).toBe(5);
    });

    it('handles zero escalations', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      const stats = await escalationRepository.getStats('t-1');

      expect(stats.total).toBe(0);
      expect(stats.unresolved).toBe(0);
      expect(stats.by_type).toEqual([]);
      expect(stats.top_reasons).toEqual([]);
    });

    it('handles multiple escalation types', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '20' }] })
        .mockResolvedValueOnce({ rows: [{ count: '10' }] })
        .mockResolvedValueOnce({
          rows: [
            { escalation_type: 'ai_escalation', count: '10' },
            { escalation_type: 'handover_keyword', count: '5' },
            { escalation_type: 'credit_limit', count: '3' },
            { escalation_type: 'off_hours', count: '2' },
          ],
        })
        .mockResolvedValueOnce({ rows: [] });

      const stats = await escalationRepository.getStats('t-1');

      expect(stats.by_type).toHaveLength(4);
      expect(stats.by_type[0].escalation_type).toBe('ai_escalation');
      expect(stats.by_type[0].count).toBe(10);
    });

    it('handles multiple top reasons', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '50' }] })
        .mockResolvedValueOnce({ rows: [{ count: '20' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            { reason: 'Pricing question', count: '15', escalation_type: 'ai_escalation' },
            { reason: 'Technical issue', count: '10', escalation_type: 'ai_escalation' },
            { reason: 'Agent requested', count: '5', escalation_type: 'handover_keyword' },
          ],
        });

      const stats = await escalationRepository.getStats('t-1');

      expect(stats.top_reasons).toHaveLength(3);
      expect(stats.top_reasons[0].reason).toBe('Pricing question');
      expect(stats.top_reasons[2].escalation_type).toBe('handover_keyword');
    });

    it('makes 4 parallel queries', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      await escalationRepository.getStats('t-1');

      expect(mockPool.query).toHaveBeenCalledTimes(4);
    });

    it('passes tenant_id to all 4 queries', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      await escalationRepository.getStats('tenant-abc');

      for (const call of (mockPool.query as jest.Mock).mock.calls) {
        expect(call[1]).toContain('tenant-abc');
      }
    });

    it('parseInt correctly converts string counts to numbers', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '999' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [{ escalation_type: 'ai_escalation', count: '999' }] })
        .mockResolvedValueOnce({ rows: [{ reason: 'test', count: '100', escalation_type: 'ai_escalation' }] });

      const stats = await escalationRepository.getStats('t-1');

      expect(typeof stats.total).toBe('number');
      expect(typeof stats.unresolved).toBe('number');
      expect(typeof stats.by_type[0].count).toBe('number');
      expect(typeof stats.top_reasons[0].count).toBe('number');
    });

    it('propagates errors if any query fails', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ count: '10' }] })
        .mockRejectedValueOnce(new Error('query failed'))
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(escalationRepository.getStats('t-1')).rejects.toThrow('query failed');
    });
  });
});
