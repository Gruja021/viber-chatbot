import { analyticsRepository } from './analytics.repository';
import { AnalyticsPeriod, AnalyticsDashboard, AnalyticsSummary } from './analytics.types';

export const analyticsService = {
  async getDashboard(tenantId: string, period: AnalyticsPeriod = '30d'): Promise<AnalyticsDashboard> {
    const [summary, daily_volumes, platform_breakdown, escalation_breakdown, top_escalation_reasons] = await Promise.all([
      analyticsRepository.getSummary(tenantId, period),
      analyticsRepository.getDailyVolumes(tenantId, period),
      analyticsRepository.getPlatformBreakdown(tenantId, period),
      analyticsRepository.getEscalationBreakdown(tenantId, period),
      analyticsRepository.getTopEscalationReasons(tenantId, period),
    ]);

    return {
      period,
      summary,
      daily_volumes,
      platform_breakdown,
      escalation_breakdown,
      top_escalation_reasons,
    };
  },

  async getSummary(tenantId: string, period: AnalyticsPeriod = '30d'): Promise<AnalyticsSummary> {
    return analyticsRepository.getSummary(tenantId, period);
  },
};
