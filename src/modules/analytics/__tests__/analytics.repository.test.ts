import { analyticsRepository } from '../analytics.repository';
import { pool } from '../../../config/database';

jest.mock('../../../config/database', () => ({
  pool: { query: jest.fn() },
}));

const mockPool = pool as jest.Mocked<typeof pool>;

describe('analyticsRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getSummary', () => {
    function mockSummaryQueries(total = '100', aiResolved = '80', escalated = '20', avgMessages = '3.5', credits = '500') {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ total, ai_resolved: aiResolved }] })
        .mockResolvedValueOnce({ rows: [{ count: escalated }] })
        .mockResolvedValueOnce({ rows: [{ avg_messages: avgMessages }] })
        .mockResolvedValueOnce({ rows: [{ total_credits: credits }] });
    }

    it('returns aggregated summary', async () => {
      mockSummaryQueries();

      const result = await analyticsRepository.getSummary('t-1', '30d');

      expect(result.total_conversations).toBe(100);
      expect(result.escalated).toBe(20);
      expect(result.ai_resolved).toBe(80);
      expect(result.ai_resolution_rate).toBe(80);
      expect(result.avg_ai_messages_per_conversation).toBe(3.5);
      expect(result.total_credits_used).toBe(500);
    });

    it('handles zero conversations', async () => {
      mockSummaryQueries('0', '0', '0', '0', '0');

      const result = await analyticsRepository.getSummary('t-1', '7d');

      expect(result.total_conversations).toBe(0);
      expect(result.ai_resolution_rate).toBe(0);
      expect(result.ai_resolved).toBe(0);
      expect(result.escalated).toBe(0);
    });

    it('calculates ai_resolved as total - escalated', async () => {
      mockSummaryQueries('50', '0', '10', '2.0', '100');

      const result = await analyticsRepository.getSummary('t-1', '30d');

      expect(result.ai_resolved).toBe(40); // 50 - 10
      expect(result.ai_resolution_rate).toBe(80); // 40/50 * 100
    });

    it('clamps ai_resolved to minimum 0 when escalated > total', async () => {
      // Edge case: more escalations than total conversations (can happen with multi-escalation per conversation)
      mockSummaryQueries('10', '0', '15', '0', '0');

      const result = await analyticsRepository.getSummary('t-1', '30d');

      expect(result.ai_resolved).toBe(0); // Math.max(0, 10 - 15)
      expect(result.ai_resolution_rate).toBe(0);
    });

    it('rounds resolution rate to nearest integer', async () => {
      mockSummaryQueries('3', '0', '1', '0', '0');

      const result = await analyticsRepository.getSummary('t-1', '30d');

      // ai_resolved = 3 - 1 = 2, rate = 2/3 * 100 = 66.666... → rounded to 67
      expect(result.ai_resolution_rate).toBe(67);
    });

    it('handles 100% resolution rate', async () => {
      mockSummaryQueries('50', '50', '0', '5.0', '200');

      const result = await analyticsRepository.getSummary('t-1', '30d');

      expect(result.ai_resolved).toBe(50);
      expect(result.ai_resolution_rate).toBe(100);
    });

    it('rounds avg_messages to 1 decimal place', async () => {
      mockSummaryQueries('10', '8', '2', '3.14159', '100');

      const result = await analyticsRepository.getSummary('t-1', '30d');

      expect(result.avg_ai_messages_per_conversation).toBe(3.1);
    });

    it('uses correct interval for each period', async () => {
      const periods: Array<{ period: '7d' | '30d' | '90d'; interval: string }> = [
        { period: '7d', interval: '7 days' },
        { period: '30d', interval: '30 days' },
        { period: '90d', interval: '90 days' },
      ];

      for (const { period, interval } of periods) {
        jest.clearAllMocks();
        mockSummaryQueries();

        await analyticsRepository.getSummary('t-1', period);

        expect(mockPool.query).toHaveBeenCalledWith(expect.any(String), ['t-1', interval]);
      }
    });

    it('makes 4 parallel queries', async () => {
      mockSummaryQueries();

      await analyticsRepository.getSummary('t-1', '30d');

      expect(mockPool.query).toHaveBeenCalledTimes(4);
    });

    it('parseInt correctly converts all string values to numbers', async () => {
      mockSummaryQueries('999', '0', '500', '7.8', '12345');

      const result = await analyticsRepository.getSummary('t-1', '30d');

      expect(typeof result.total_conversations).toBe('number');
      expect(typeof result.escalated).toBe('number');
      expect(typeof result.ai_resolved).toBe('number');
      expect(typeof result.ai_resolution_rate).toBe('number');
      expect(typeof result.avg_ai_messages_per_conversation).toBe('number');
      expect(typeof result.total_credits_used).toBe('number');
    });

    it('propagates errors if any query fails', async () => {
      (mockPool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ total: '10', ai_resolved: '8' }] })
        .mockRejectedValueOnce(new Error('query failed'))
        .mockResolvedValueOnce({ rows: [{ avg_messages: '0' }] })
        .mockResolvedValueOnce({ rows: [{ total_credits: '0' }] });

      await expect(analyticsRepository.getSummary('t-1', '30d')).rejects.toThrow('query failed');
    });
  });

  describe('getDailyVolumes', () => {
    it('returns daily breakdown', async () => {
      const mockRows = [
        { date: '2024-01-01', conversations: 5, messages: 20, escalations: 1 },
        { date: '2024-01-02', conversations: 3, messages: 10, escalations: 0 },
      ];
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: mockRows });

      const result = await analyticsRepository.getDailyVolumes('t-1', '7d');

      expect(result).toHaveLength(2);
      expect(result[0].conversations).toBe(5);
      expect(result[0].messages).toBe(20);
      expect(result[0].escalations).toBe(1);
    });

    it('returns empty array for no data', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await analyticsRepository.getDailyVolumes('t-1', '7d');
      expect(result).toEqual([]);
    });

    it('passes correct interval', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await analyticsRepository.getDailyVolumes('t-1', '90d');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', '90 days']
      );
    });

    it('uses generate_series for date range', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await analyticsRepository.getDailyVolumes('t-1', '30d');

      const query = (mockPool.query as jest.Mock).mock.calls[0][0];
      expect(query).toContain('generate_series');
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('timeout'));

      await expect(analyticsRepository.getDailyVolumes('t-1', '30d')).rejects.toThrow('timeout');
    });
  });

  describe('getPlatformBreakdown', () => {
    it('returns platform percentages', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [
          { platform: 'viber', count: '60' },
          { platform: 'telegram', count: '40' },
        ],
      });

      const result = await analyticsRepository.getPlatformBreakdown('t-1', '30d');

      expect(result).toHaveLength(2);
      expect(result[0].platform).toBe('viber');
      expect(result[0].count).toBe(60);
      expect(result[0].percentage).toBe(60);
      expect(result[1].platform).toBe('telegram');
      expect(result[1].percentage).toBe(40);
    });

    it('handles zero total (empty results)', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await analyticsRepository.getPlatformBreakdown('t-1', '30d');
      expect(result).toEqual([]);
    });

    it('handles single platform', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [{ platform: 'viber', count: '50' }],
      });

      const result = await analyticsRepository.getPlatformBreakdown('t-1', '30d');

      expect(result).toHaveLength(1);
      expect(result[0].percentage).toBe(100);
    });

    it('rounds percentages', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [
          { platform: 'viber', count: '1' },
          { platform: 'telegram', count: '2' },
        ],
      });

      const result = await analyticsRepository.getPlatformBreakdown('t-1', '30d');

      // viber: 1/3 = 33.33% → 33, telegram: 2/3 = 66.67% → 67
      expect(result[0].percentage).toBe(33);
      expect(result[1].percentage).toBe(67);
    });

    it('passes correct interval', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await analyticsRepository.getPlatformBreakdown('t-1', '7d');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', '7 days']
      );
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('error'));

      await expect(analyticsRepository.getPlatformBreakdown('t-1', '30d')).rejects.toThrow('error');
    });
  });

  describe('getEscalationBreakdown', () => {
    it('returns breakdown by type', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [
          { escalation_type: 'ai_escalation', count: '15' },
          { escalation_type: 'handover_keyword', count: '5' },
        ],
      });

      const result = await analyticsRepository.getEscalationBreakdown('t-1', '30d');

      expect(result).toHaveLength(2);
      expect(result[0].escalation_type).toBe('ai_escalation');
      expect(result[0].count).toBe(15);
    });

    it('returns empty array when no escalations', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await analyticsRepository.getEscalationBreakdown('t-1', '30d');
      expect(result).toEqual([]);
    });

    it('handles all 4 escalation types', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [
          { escalation_type: 'ai_escalation', count: '10' },
          { escalation_type: 'credit_limit', count: '5' },
          { escalation_type: 'handover_keyword', count: '3' },
          { escalation_type: 'off_hours', count: '2' },
        ],
      });

      const result = await analyticsRepository.getEscalationBreakdown('t-1', '30d');

      expect(result).toHaveLength(4);
      expect(result.map(r => r.escalation_type)).toEqual([
        'ai_escalation', 'credit_limit', 'handover_keyword', 'off_hours',
      ]);
    });

    it('parseInt correctly converts counts', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [{ escalation_type: 'ai_escalation', count: '999' }],
      });

      const result = await analyticsRepository.getEscalationBreakdown('t-1', '30d');
      expect(typeof result[0].count).toBe('number');
    });

    it('passes correct interval', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await analyticsRepository.getEscalationBreakdown('t-1', '90d');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', '90 days']
      );
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('error'));

      await expect(analyticsRepository.getEscalationBreakdown('t-1', '30d')).rejects.toThrow('error');
    });
  });

  describe('getTopEscalationReasons', () => {
    it('returns top reasons', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [
          { reason: 'Cannot answer pricing question', count: '10' },
          { reason: 'Technical issue', count: '5' },
        ],
      });

      const result = await analyticsRepository.getTopEscalationReasons('t-1', '30d');

      expect(result).toHaveLength(2);
      expect(result[0].reason).toBe('Cannot answer pricing question');
      expect(result[0].count).toBe(10);
    });

    it('respects limit parameter', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await analyticsRepository.getTopEscalationReasons('t-1', '30d', 5);

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', '30 days', 5]
      );
    });

    it('defaults limit to 10', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      await analyticsRepository.getTopEscalationReasons('t-1', '30d');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['t-1', '30 days', 10]
      );
    });

    it('returns empty array when no reasons', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const result = await analyticsRepository.getTopEscalationReasons('t-1', '30d');
      expect(result).toEqual([]);
    });

    it('parseInt correctly converts counts', async () => {
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [{ reason: 'test', count: '42' }],
      });

      const result = await analyticsRepository.getTopEscalationReasons('t-1', '30d');
      expect(typeof result[0].count).toBe('number');
    });

    it('propagates database errors', async () => {
      (mockPool.query as jest.Mock).mockRejectedValue(new Error('error'));

      await expect(analyticsRepository.getTopEscalationReasons('t-1', '30d')).rejects.toThrow('error');
    });
  });
});
