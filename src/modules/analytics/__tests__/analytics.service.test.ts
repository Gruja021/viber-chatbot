import { analyticsService } from '../analytics.service';
import { analyticsRepository } from '../analytics.repository';

jest.mock('../analytics.repository');

const mockRepo = analyticsRepository as jest.Mocked<typeof analyticsRepository>;

const mockSummary = {
  total_conversations: 100,
  ai_resolved: 80,
  escalated: 20,
  ai_resolution_rate: 80,
  avg_ai_messages_per_conversation: 3.5,
  total_credits_used: 500,
};

function setupDashboardMocks() {
  mockRepo.getSummary.mockResolvedValue(mockSummary);
  mockRepo.getDailyVolumes.mockResolvedValue([]);
  mockRepo.getPlatformBreakdown.mockResolvedValue([]);
  mockRepo.getEscalationBreakdown.mockResolvedValue([]);
  mockRepo.getTopEscalationReasons.mockResolvedValue([]);
}

describe('analyticsService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getDashboard', () => {
    it('combines all analytics data', async () => {
      setupDashboardMocks();

      const result = await analyticsService.getDashboard('t-1', '30d');

      expect(result.period).toBe('30d');
      expect(result.summary).toEqual(mockSummary);
      expect(result.daily_volumes).toEqual([]);
      expect(result.platform_breakdown).toEqual([]);
      expect(result.escalation_breakdown).toEqual([]);
      expect(result.top_escalation_reasons).toEqual([]);
    });

    it('defaults to 30d period', async () => {
      setupDashboardMocks();

      const result = await analyticsService.getDashboard('t-1');

      expect(result.period).toBe('30d');
      expect(mockRepo.getSummary).toHaveBeenCalledWith('t-1', '30d');
    });

    it('passes correct period to all repository calls', async () => {
      setupDashboardMocks();

      await analyticsService.getDashboard('t-1', '7d');

      expect(mockRepo.getSummary).toHaveBeenCalledWith('t-1', '7d');
      expect(mockRepo.getDailyVolumes).toHaveBeenCalledWith('t-1', '7d');
      expect(mockRepo.getPlatformBreakdown).toHaveBeenCalledWith('t-1', '7d');
      expect(mockRepo.getEscalationBreakdown).toHaveBeenCalledWith('t-1', '7d');
      expect(mockRepo.getTopEscalationReasons).toHaveBeenCalledWith('t-1', '7d');
    });

    it('passes 90d period to all repository calls', async () => {
      setupDashboardMocks();

      await analyticsService.getDashboard('t-1', '90d');

      expect(mockRepo.getSummary).toHaveBeenCalledWith('t-1', '90d');
      expect(mockRepo.getDailyVolumes).toHaveBeenCalledWith('t-1', '90d');
    });

    it('makes 5 parallel repository calls', async () => {
      setupDashboardMocks();

      await analyticsService.getDashboard('t-1', '30d');

      expect(mockRepo.getSummary).toHaveBeenCalledTimes(1);
      expect(mockRepo.getDailyVolumes).toHaveBeenCalledTimes(1);
      expect(mockRepo.getPlatformBreakdown).toHaveBeenCalledTimes(1);
      expect(mockRepo.getEscalationBreakdown).toHaveBeenCalledTimes(1);
      expect(mockRepo.getTopEscalationReasons).toHaveBeenCalledTimes(1);
    });

    it('includes all data in response', async () => {
      const dailyVolumes = [{ date: '2024-01-01', conversations: 5, messages: 20, escalations: 1 }];
      const platformBreakdown = [{ platform: 'viber', count: 60, percentage: 100 }];
      const escalationBreakdown = [{ escalation_type: 'ai_escalation', count: 10 }];
      const topReasons = [{ reason: 'Cannot answer', count: 5 }];

      mockRepo.getSummary.mockResolvedValue(mockSummary);
      mockRepo.getDailyVolumes.mockResolvedValue(dailyVolumes);
      mockRepo.getPlatformBreakdown.mockResolvedValue(platformBreakdown);
      mockRepo.getEscalationBreakdown.mockResolvedValue(escalationBreakdown);
      mockRepo.getTopEscalationReasons.mockResolvedValue(topReasons);

      const result = await analyticsService.getDashboard('t-1', '30d');

      expect(result.daily_volumes).toEqual(dailyVolumes);
      expect(result.platform_breakdown).toEqual(platformBreakdown);
      expect(result.escalation_breakdown).toEqual(escalationBreakdown);
      expect(result.top_escalation_reasons).toEqual(topReasons);
    });

    it('propagates error when any repository call fails', async () => {
      mockRepo.getSummary.mockRejectedValue(new Error('summary failed'));
      mockRepo.getDailyVolumes.mockResolvedValue([]);
      mockRepo.getPlatformBreakdown.mockResolvedValue([]);
      mockRepo.getEscalationBreakdown.mockResolvedValue([]);
      mockRepo.getTopEscalationReasons.mockResolvedValue([]);

      await expect(analyticsService.getDashboard('t-1')).rejects.toThrow('summary failed');
    });

    it('propagates error when daily volumes fails', async () => {
      mockRepo.getSummary.mockResolvedValue(mockSummary);
      mockRepo.getDailyVolumes.mockRejectedValue(new Error('volumes failed'));
      mockRepo.getPlatformBreakdown.mockResolvedValue([]);
      mockRepo.getEscalationBreakdown.mockResolvedValue([]);
      mockRepo.getTopEscalationReasons.mockResolvedValue([]);

      await expect(analyticsService.getDashboard('t-1')).rejects.toThrow('volumes failed');
    });
  });

  describe('getSummary', () => {
    it('delegates to repository', async () => {
      mockRepo.getSummary.mockResolvedValue(mockSummary);

      const result = await analyticsService.getSummary('t-1', '90d');

      expect(result).toEqual(mockSummary);
      expect(mockRepo.getSummary).toHaveBeenCalledWith('t-1', '90d');
    });

    it('defaults to 30d', async () => {
      mockRepo.getSummary.mockResolvedValue(mockSummary);

      await analyticsService.getSummary('t-1');

      expect(mockRepo.getSummary).toHaveBeenCalledWith('t-1', '30d');
    });

    it('passes 7d period', async () => {
      mockRepo.getSummary.mockResolvedValue(mockSummary);

      await analyticsService.getSummary('t-1', '7d');

      expect(mockRepo.getSummary).toHaveBeenCalledWith('t-1', '7d');
    });

    it('propagates repository errors', async () => {
      mockRepo.getSummary.mockRejectedValue(new Error('error'));

      await expect(analyticsService.getSummary('t-1')).rejects.toThrow('error');
    });
  });
});
