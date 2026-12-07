import { knowledgeBaseService } from '../knowledge-base.service';
import { knowledgeBaseRepository } from '../knowledge-base.repository';
import { escalationRepository } from '../../escalation/escalation.repository';

jest.mock('../knowledge-base.repository');
jest.mock('../../escalation/escalation.repository');

const mockRepo = knowledgeBaseRepository as jest.Mocked<typeof knowledgeBaseRepository>;
const mockEscRepo = escalationRepository as jest.Mocked<typeof escalationRepository>;

const mockEntry = {
  id: 'kb-1',
  tenant_id: 't-1',
  question: 'What is your return policy?',
  answer: '30 day returns.',
  keywords: ['return'],
  is_active: true,
  usage_count: 0,
  created_at: new Date(),
  updated_at: new Date(),
};

describe('knowledgeBaseService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getEntries', () => {
    it('delegates to repository', async () => {
      mockRepo.findByTenantId.mockResolvedValue([mockEntry]);

      const result = await knowledgeBaseService.getEntries('t-1', { search: 'return' });

      expect(result).toHaveLength(1);
      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', { search: 'return' });
    });

    it('passes all options to repository', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      await knowledgeBaseService.getEntries('t-1', { search: 'test', limit: 10, offset: 20 });

      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', { search: 'test', limit: 10, offset: 20 });
    });

    it('defaults to empty options', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      await knowledgeBaseService.getEntries('t-1');

      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', {});
    });

    it('returns empty array when no entries', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      const result = await knowledgeBaseService.getEntries('t-1');
      expect(result).toEqual([]);
    });

    it('propagates repository errors', async () => {
      mockRepo.findByTenantId.mockRejectedValue(new Error('DB error'));

      await expect(knowledgeBaseService.getEntries('t-1')).rejects.toThrow('DB error');
    });
  });

  describe('createEntry', () => {
    it('creates and returns entry', async () => {
      mockRepo.create.mockResolvedValue(mockEntry);

      const result = await knowledgeBaseService.createEntry('t-1', {
        question: 'q',
        answer: 'a',
      });

      expect(result).toEqual(mockEntry);
      expect(mockRepo.create).toHaveBeenCalledWith('t-1', { question: 'q', answer: 'a' });
    });

    it('passes keywords to repository', async () => {
      mockRepo.create.mockResolvedValue(mockEntry);

      await knowledgeBaseService.createEntry('t-1', {
        question: 'q',
        answer: 'a',
        keywords: ['k1', 'k2'],
      });

      expect(mockRepo.create).toHaveBeenCalledWith('t-1', {
        question: 'q',
        answer: 'a',
        keywords: ['k1', 'k2'],
      });
    });

    it('propagates repository errors', async () => {
      mockRepo.create.mockRejectedValue(new Error('create failed'));

      await expect(
        knowledgeBaseService.createEntry('t-1', { question: 'q', answer: 'a' })
      ).rejects.toThrow('create failed');
    });
  });

  describe('createFromEscalation', () => {
    it('creates entry and marks escalation resolved', async () => {
      mockRepo.create.mockResolvedValue(mockEntry);
      mockEscRepo.markResolved.mockResolvedValue({ id: 'e-1' } as any);

      const result = await knowledgeBaseService.createFromEscalation('t-1', 'e-1', {
        question: 'q',
        answer: 'a',
      });

      expect(result).toEqual(mockEntry);
      expect(mockRepo.create).toHaveBeenCalledWith('t-1', { question: 'q', answer: 'a' });
      expect(mockEscRepo.markResolved).toHaveBeenCalledWith('e-1', 'kb-1');
    });

    it('links the new KB entry id to the escalation', async () => {
      const createdEntry = { ...mockEntry, id: 'new-kb-id' };
      mockRepo.create.mockResolvedValue(createdEntry);
      mockEscRepo.markResolved.mockResolvedValue({ id: 'e-1' } as any);

      await knowledgeBaseService.createFromEscalation('t-1', 'e-1', {
        question: 'q',
        answer: 'a',
      });

      expect(mockEscRepo.markResolved).toHaveBeenCalledWith('e-1', 'new-kb-id');
    });

    it('propagates error when KB create fails', async () => {
      mockRepo.create.mockRejectedValue(new Error('create failed'));

      await expect(
        knowledgeBaseService.createFromEscalation('t-1', 'e-1', { question: 'q', answer: 'a' })
      ).rejects.toThrow('create failed');

      // markResolved should NOT be called if create fails
      expect(mockEscRepo.markResolved).not.toHaveBeenCalled();
    });

    it('propagates error when markResolved fails', async () => {
      mockRepo.create.mockResolvedValue(mockEntry);
      mockEscRepo.markResolved.mockRejectedValue(new Error('resolve failed'));

      await expect(
        knowledgeBaseService.createFromEscalation('t-1', 'e-1', { question: 'q', answer: 'a' })
      ).rejects.toThrow('resolve failed');
    });
  });

  describe('updateEntry', () => {
    it('updates and returns entry', async () => {
      mockRepo.update.mockResolvedValue({ ...mockEntry, answer: 'Updated' });

      const result = await knowledgeBaseService.updateEntry('kb-1', { answer: 'Updated' });

      expect(result?.answer).toBe('Updated');
    });

    it('returns null when not found', async () => {
      mockRepo.update.mockResolvedValue(null);

      const result = await knowledgeBaseService.updateEntry('missing', { answer: 'x' });
      expect(result).toBeNull();
    });

    it('passes all update fields to repository', async () => {
      mockRepo.update.mockResolvedValue(mockEntry);

      await knowledgeBaseService.updateEntry('kb-1', {
        question: 'New Q',
        answer: 'New A',
        keywords: ['new'],
        is_active: false,
      });

      expect(mockRepo.update).toHaveBeenCalledWith('kb-1', {
        question: 'New Q',
        answer: 'New A',
        keywords: ['new'],
        is_active: false,
      });
    });

    it('propagates repository errors', async () => {
      mockRepo.update.mockRejectedValue(new Error('update failed'));

      await expect(
        knowledgeBaseService.updateEntry('kb-1', { answer: 'x' })
      ).rejects.toThrow('update failed');
    });
  });

  describe('deleteEntry', () => {
    it('returns true on success', async () => {
      mockRepo.delete.mockResolvedValue(true);

      const result = await knowledgeBaseService.deleteEntry('kb-1');
      expect(result).toBe(true);
    });

    it('returns false when not found', async () => {
      mockRepo.delete.mockResolvedValue(false);

      const result = await knowledgeBaseService.deleteEntry('missing');
      expect(result).toBe(false);
    });

    it('propagates repository errors', async () => {
      mockRepo.delete.mockRejectedValue(new Error('delete failed'));

      await expect(knowledgeBaseService.deleteEntry('kb-1')).rejects.toThrow('delete failed');
    });
  });

  describe('searchRelevant', () => {
    it('delegates to repository', async () => {
      mockRepo.searchRelevant.mockResolvedValue([mockEntry]);

      const result = await knowledgeBaseService.searchRelevant('t-1', 'return', 3);

      expect(result).toHaveLength(1);
      expect(mockRepo.searchRelevant).toHaveBeenCalledWith('t-1', 'return', 3);
    });

    it('defaults limit to 5', async () => {
      mockRepo.searchRelevant.mockResolvedValue([]);

      await knowledgeBaseService.searchRelevant('t-1', 'query');

      expect(mockRepo.searchRelevant).toHaveBeenCalledWith('t-1', 'query', 5);
    });

    it('returns empty array when no matches', async () => {
      mockRepo.searchRelevant.mockResolvedValue([]);

      const result = await knowledgeBaseService.searchRelevant('t-1', 'nonexistent');
      expect(result).toEqual([]);
    });

    it('propagates repository errors', async () => {
      mockRepo.searchRelevant.mockRejectedValue(new Error('search failed'));

      await expect(
        knowledgeBaseService.searchRelevant('t-1', 'query')
      ).rejects.toThrow('search failed');
    });
  });
});
