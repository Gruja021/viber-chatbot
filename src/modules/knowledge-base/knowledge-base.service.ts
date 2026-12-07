import { logger } from '../../config/logger';
import { knowledgeBaseRepository } from './knowledge-base.repository';
import { escalationRepository } from '../escalation/escalation.repository';
import { KnowledgeBaseEntry, CreateKBInput, UpdateKBInput } from './knowledge-base.types';

export const knowledgeBaseService = {
  async getEntries(
    tenantId: string,
    options: { search?: string; limit?: number; offset?: number } = {}
  ): Promise<KnowledgeBaseEntry[]> {
    return knowledgeBaseRepository.findByTenantId(tenantId, options);
  },

  async createEntry(tenantId: string, input: CreateKBInput): Promise<KnowledgeBaseEntry> {
    const entry = await knowledgeBaseRepository.create(tenantId, input);
    logger.info({ tenantId, entryId: entry.id }, 'Knowledge base entry created');
    return entry;
  },

  async createFromEscalation(
    tenantId: string,
    escalationId: string,
    input: CreateKBInput
  ): Promise<KnowledgeBaseEntry> {
    const entry = await knowledgeBaseRepository.create(tenantId, input);
    await escalationRepository.markResolved(escalationId, entry.id);
    logger.info({ tenantId, entryId: entry.id, escalationId }, 'KB entry created from escalation');
    return entry;
  },

  async updateEntry(id: string, input: UpdateKBInput): Promise<KnowledgeBaseEntry | null> {
    const updated = await knowledgeBaseRepository.update(id, input);
    if (updated) logger.info({ entryId: id }, 'Knowledge base entry updated');
    return updated;
  },

  async deleteEntry(id: string): Promise<boolean> {
    const deleted = await knowledgeBaseRepository.delete(id);
    if (deleted) logger.info({ entryId: id }, 'Knowledge base entry deleted');
    return deleted;
  },

  async searchRelevant(tenantId: string, query: string, limit: number = 5): Promise<KnowledgeBaseEntry[]> {
    return knowledgeBaseRepository.searchRelevant(tenantId, query, limit);
  },
};
