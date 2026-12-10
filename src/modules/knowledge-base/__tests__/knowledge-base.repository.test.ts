import { knowledgeBaseRepository } from '../knowledge-base.repository';
import { pool } from '../../../config/database';

jest.mock('../../../config/database', () => ({
  pool: { query: jest.fn() },
}));

const mockPool = pool as jest.Mocked<typeof pool>;

const mockEntry = {
  id: 'kb-1',
  tenant_id: 't-1',
  question: 'What is your return policy?',
  answer: 'You can return items within 30 days.',
  keywords: ['return', 'refund'],
  is_active: true,
  usage_count: 0,
  created_at: new Date(),
  updated_at: new Date(),
};

describe('knowledgeBaseRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('findByTenantId', () => {
    it('returns entries for tenant', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      const result = await knowledgeBaseRepository.findByTenantId('t-1');

      expect(result).toHaveLength(1);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id = $1'),
        ['t-1', 50, 0]
      );
    });

    it('applies search filter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findByTenantId('t-1', { search: 'return' });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('plainto_tsquery'),
        ['t-1', 'return', 50, 0]
      );
    });

    it('applies pagination', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findByTenantId('t-1', { limit: 10, offset: 20 });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 10, 20]
      );
    });

    it('combines search with custom pagination', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findByTenantId('t-1', { search: 'pricing', limit: 5, offset: 10 });

      // With search: params are [tenantId, search, limit, offset]
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('plainto_tsquery'),
        ['t-1', 'pricing', 5, 10]
      );
      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('LIMIT $3');
      expect(query).toContain('OFFSET $4');
    });

    it('defaults limit to 50 and offset to 0', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findByTenantId('t-1', {});

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 50, 0]
      );
    });

    it('returns empty array when no entries found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await knowledgeBaseRepository.findByTenantId('t-1');
      expect(result).toEqual([]);
    });

    it('orders by created_at DESC', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findByTenantId('t-1');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('ORDER BY created_at DESC');
    });

    it('without search param uses only tenant_id condition', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findByTenantId('t-1');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).not.toContain('plainto_tsquery');
      // Without search: params = [tenantId, limit, offset] → LIMIT $2 OFFSET $3
      expect(query).toContain('LIMIT $2');
      expect(query).toContain('OFFSET $3');
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('timeout'));

      await expect(knowledgeBaseRepository.findByTenantId('t-1')).rejects.toThrow('timeout');
    });
  });

  describe('findById', () => {
    it('returns entry when found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      const result = await knowledgeBaseRepository.findById('kb-1');
      expect(result).toEqual(mockEntry);
    });

    it('returns null when not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await knowledgeBaseRepository.findById('missing');
      expect(result).toBeNull();
    });

    it('queries by id parameter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.findById('kb-123');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE id = $1'),
        ['kb-123']
      );
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('connection lost'));

      await expect(knowledgeBaseRepository.findById('kb-1')).rejects.toThrow('connection lost');
    });
  });

  describe('create', () => {
    it('inserts entry and returns it', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      const result = await knowledgeBaseRepository.create('t-1', {
        question: 'What is your return policy?',
        answer: 'You can return items within 30 days.',
        keywords: ['return', 'refund'],
      });

      expect(result).toEqual(mockEntry);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO knowledge_base'),
        ['t-1', 'What is your return policy?', 'You can return items within 30 days.', ['return', 'refund'], true]
      );
    });

    it('defaults keywords to empty array', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      await knowledgeBaseRepository.create('t-1', {
        question: 'q',
        answer: 'a',
      });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'q', 'a', [], true]
      );
    });

    it('defaults is_active to true', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      await knowledgeBaseRepository.create('t-1', {
        question: 'q',
        answer: 'a',
      });

      const params = (mockPool.query as jest.Mock).mock.calls[0][1];
      expect(params[4]).toBe(true);
    });

    it('respects explicit is_active=false', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ ...mockEntry, is_active: false }] });

      await knowledgeBaseRepository.create('t-1', {
        question: 'q',
        answer: 'a',
        is_active: false,
      });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'q', 'a', [], false]
      );
    });

    it('handles empty keywords array', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      await knowledgeBaseRepository.create('t-1', {
        question: 'q',
        answer: 'a',
        keywords: [],
      });

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'q', 'a', [], true]
      );
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('insert failed'));

      await expect(
        knowledgeBaseRepository.create('t-1', { question: 'q', answer: 'a' })
      ).rejects.toThrow('insert failed');
    });
  });

  describe('update', () => {
    it('updates specified fields', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ ...mockEntry, answer: 'Updated' }] });

      const result = await knowledgeBaseRepository.update('kb-1', { answer: 'Updated' });

      expect(result?.answer).toBe('Updated');
    });

    it('returns entry unchanged when no fields provided', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      const result = await knowledgeBaseRepository.update('kb-1', {});

      expect(result).toEqual(mockEntry);
    });

    it('returns null when not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await knowledgeBaseRepository.update('missing', { answer: 'x' });
      expect(result).toBeNull();
    });

    it('updates multiple fields at once', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ ...mockEntry, question: 'New Q', answer: 'New A', keywords: ['new'] }] });

      await knowledgeBaseRepository.update('kb-1', {
        question: 'New Q',
        answer: 'New A',
        keywords: ['new'],
      });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('question = $1');
      expect(query).toContain('answer = $2');
      expect(query).toContain('keywords = $3');
      expect(query).toContain('updated_at = NOW()');
    });

    it('updates is_active field', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ ...mockEntry, is_active: false }] });

      await knowledgeBaseRepository.update('kb-1', { is_active: false });

      const params = (mockPool.query as jest.Mock).mock.calls[0][1];
      expect(params).toContain(false);
    });

    it('updates only question field', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [{ ...mockEntry, question: 'New Q' }] });

      await knowledgeBaseRepository.update('kb-1', { question: 'New Q' });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('question = $1');
      expect(query).not.toContain('answer = $');
    });

    it('sets updated_at = NOW() on any update', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      await knowledgeBaseRepository.update('kb-1', { answer: 'Updated' });

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('updated_at = NOW()');
    });

    it('when no fields provided, calls findById instead of UPDATE', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      await knowledgeBaseRepository.update('kb-1', {});

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('WHERE id = $1');
      expect(query).not.toContain('UPDATE');
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('update failed'));

      await expect(
        knowledgeBaseRepository.update('kb-1', { answer: 'x' })
      ).rejects.toThrow('update failed');
    });
  });

  describe('delete', () => {
    it('returns true on success', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: 1 });

      const result = await knowledgeBaseRepository.delete('kb-1');
      expect(result).toBe(true);
    });

    it('returns false when not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: 0 });

      const result = await knowledgeBaseRepository.delete('missing');
      expect(result).toBe(false);
    });

    it('handles null rowCount', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rowCount: null });

      const result = await knowledgeBaseRepository.delete('kb-1');
      expect(result).toBe(false);
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('delete failed'));

      await expect(knowledgeBaseRepository.delete('kb-1')).rejects.toThrow('delete failed');
    });
  });

  describe('searchRelevant', () => {
    it('returns ranked results', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [mockEntry] });

      const result = await knowledgeBaseRepository.searchRelevant('t-1', 'return policy');

      expect(result).toHaveLength(1);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('ts_rank'),
        ['t-1', 'return policy', 5]
      );
    });

    it('includes keyword matching in search query', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.searchRelevant('t-1', 'dostava');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('unnest(keywords)');
      expect(query).toContain('POSITION(LOWER(kw) IN LOWER($2))');
    });

    it('uses COALESCE for fallback rank on keyword-only matches', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.searchRelevant('t-1', 'test');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('COALESCE');
      expect(query).toContain('0.1');
    });

    it('respects limit parameter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.searchRelevant('t-1', 'query', 3);

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'query', 3]
      );
    });

    it('defaults limit to 5', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.searchRelevant('t-1', 'query');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', 'query', 5]
      );
    });

    it('only searches active entries', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.searchRelevant('t-1', 'query');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('is_active = true');
    });

    it('orders by rank DESC', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.searchRelevant('t-1', 'query');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('ORDER BY rank DESC');
    });

    it('returns empty array when no matches', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await knowledgeBaseRepository.searchRelevant('t-1', 'nonexistent');
      expect(result).toEqual([]);
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('search failed'));

      await expect(
        knowledgeBaseRepository.searchRelevant('t-1', 'query')
      ).rejects.toThrow('search failed');
    });
  });

  describe('incrementUsageCount', () => {
    it('increments usage count', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.incrementUsageCount('kb-1');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('usage_count = usage_count + 1'),
        ['kb-1']
      );
    });

    it('queries by id parameter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await knowledgeBaseRepository.incrementUsageCount('kb-specific');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE id = $1'),
        ['kb-specific']
      );
    });

    it('does not throw when entry does not exist', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 0 });

      // Should not throw even if no rows affected
      await expect(
        knowledgeBaseRepository.incrementUsageCount('missing')
      ).resolves.toBeUndefined();
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('increment failed'));

      await expect(
        knowledgeBaseRepository.incrementUsageCount('kb-1')
      ).rejects.toThrow('increment failed');
    });
  });
});
