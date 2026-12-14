import { logger } from '../../config/logger';
import { escalationRepository } from './escalation.repository';
import { Escalation, CreateEscalationInput, EscalationStats, EscalationQueryOptions } from './escalation.types';

export const escalationService = {
  async logEscalation(input: CreateEscalationInput): Promise<Escalation> {
    const escalation = await escalationRepository.create(input);
    logger.info(
      { tenantId: input.tenant_id, conversationId: input.conversation_id, type: input.escalation_type },
      'Escalation logged'
    );
    return escalation;
  },

  async getEscalations(
    tenantId: string,
    options: EscalationQueryOptions = {}
  ): Promise<Escalation[]> {
    return escalationRepository.findByTenantId(tenantId, options);
  },

  async getStats(tenantId: string): Promise<EscalationStats> {
    return escalationRepository.getStats(tenantId);
  },

  async deleteEscalation(id: string): Promise<boolean> {
    const deleted = await escalationRepository.deleteById(id);
    if (deleted) {
      logger.info({ escalationId: id }, 'Escalation deleted');
    }
    return deleted;
  },

  async deleteResolved(tenantId: string): Promise<number> {
    const count = await escalationRepository.deleteResolved(tenantId);
    logger.info({ tenantId, count }, 'Resolved escalations deleted');
    return count;
  },

  async markResolved(id: string, knowledgeBaseEntryId?: string): Promise<Escalation | null> {
    const updated = await escalationRepository.markResolved(id, knowledgeBaseEntryId);
    if (updated) {
      logger.info({ escalationId: id }, 'Escalation marked as resolved');
    }
    return updated;
  },
};
