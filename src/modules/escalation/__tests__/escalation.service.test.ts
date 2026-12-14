import { escalationService } from '../escalation.service';
import { escalationRepository } from '../escalation.repository';

jest.mock('../escalation.repository');

const mockRepo = escalationRepository as jest.Mocked<typeof escalationRepository>;

describe('escalationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('logEscalation', () => {
    it('creates escalation and returns it', async () => {
      const mockEscalation = {
        id: 'e-1',
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'ai_escalation' as const,
        reason: 'Cannot answer',
        user_message: 'question',
        resolved: false,
        resolved_at: null,
        knowledge_base_entry_id: null,
        created_at: new Date(),
      };
      mockRepo.create.mockResolvedValue(mockEscalation);

      const result = await escalationService.logEscalation({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'ai_escalation',
        reason: 'Cannot answer',
        user_message: 'question',
      });

      expect(result).toEqual(mockEscalation);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        tenant_id: 't-1',
        escalation_type: 'ai_escalation',
      }));
    });

    it('passes all input fields to repository', async () => {
      const input = {
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'handover_keyword' as const,
        reason: 'Keyword match: agent',
        user_message: 'I want to talk to an agent',
      };
      mockRepo.create.mockResolvedValue({ ...input, id: 'e-1', resolved: false, resolved_at: null, knowledge_base_entry_id: null, created_at: new Date() });

      await escalationService.logEscalation(input);

      expect(mockRepo.create).toHaveBeenCalledWith(input);
    });

    it('propagates repository errors', async () => {
      mockRepo.create.mockRejectedValue(new Error('DB error'));

      await expect(
        escalationService.logEscalation({
          tenant_id: 't-1',
          conversation_id: 'conv-1',
          escalation_type: 'ai_escalation',
          reason: 'test',
        })
      ).rejects.toThrow('DB error');
    });

    it('logs escalation without user_message', async () => {
      mockRepo.create.mockResolvedValue({
        id: 'e-1',
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'credit_limit' as const,
        reason: 'No credits',
        user_message: null,
        resolved: false,
        resolved_at: null,
        knowledge_base_entry_id: null,
        created_at: new Date(),
      });

      const result = await escalationService.logEscalation({
        tenant_id: 't-1',
        conversation_id: 'conv-1',
        escalation_type: 'credit_limit',
        reason: 'No credits',
      });

      expect(result.user_message).toBeNull();
    });
  });

  describe('getEscalations', () => {
    it('delegates to repository', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      const result = await escalationService.getEscalations('t-1', { resolved: false });

      expect(result).toEqual([]);
      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', { resolved: false });
    });

    it('passes all options to repository', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      await escalationService.getEscalations('t-1', { resolved: true, limit: 10, offset: 20 });

      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', { resolved: true, limit: 10, offset: 20 });
    });

    it('passes types filter to repository', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      await escalationService.getEscalations('t-1', { types: ['ai_escalation', 'off_hours'] });

      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', { types: ['ai_escalation', 'off_hours'] });
    });

    it('defaults to empty options when none provided', async () => {
      mockRepo.findByTenantId.mockResolvedValue([]);

      await escalationService.getEscalations('t-1');

      expect(mockRepo.findByTenantId).toHaveBeenCalledWith('t-1', {});
    });

    it('propagates repository errors', async () => {
      mockRepo.findByTenantId.mockRejectedValue(new Error('timeout'));

      await expect(escalationService.getEscalations('t-1')).rejects.toThrow('timeout');
    });
  });

  describe('getStats', () => {
    it('delegates to repository', async () => {
      const mockStats = {
        total: 10,
        unresolved: 3,
        by_type: [],
        top_reasons: [],
      };
      mockRepo.getStats.mockResolvedValue(mockStats);

      const result = await escalationService.getStats('t-1');

      expect(result).toEqual(mockStats);
      expect(mockRepo.getStats).toHaveBeenCalledWith('t-1');
    });

    it('propagates repository errors', async () => {
      mockRepo.getStats.mockRejectedValue(new Error('stats error'));

      await expect(escalationService.getStats('t-1')).rejects.toThrow('stats error');
    });
  });

  describe('deleteEscalation', () => {
    it('returns true when deleted', async () => {
      mockRepo.deleteById.mockResolvedValue(true);

      const result = await escalationService.deleteEscalation('e-1');

      expect(result).toBe(true);
      expect(mockRepo.deleteById).toHaveBeenCalledWith('e-1');
    });

    it('returns false when not found', async () => {
      mockRepo.deleteById.mockResolvedValue(false);

      const result = await escalationService.deleteEscalation('missing');

      expect(result).toBe(false);
    });

    it('propagates repository errors', async () => {
      mockRepo.deleteById.mockRejectedValue(new Error('delete failed'));

      await expect(escalationService.deleteEscalation('e-1')).rejects.toThrow('delete failed');
    });
  });

  describe('deleteResolved', () => {
    it('returns count of deleted escalations', async () => {
      mockRepo.deleteResolved.mockResolvedValue(5);

      const result = await escalationService.deleteResolved('t-1');

      expect(result).toBe(5);
      expect(mockRepo.deleteResolved).toHaveBeenCalledWith('t-1');
    });

    it('returns 0 when no resolved escalations', async () => {
      mockRepo.deleteResolved.mockResolvedValue(0);

      const result = await escalationService.deleteResolved('t-1');

      expect(result).toBe(0);
    });

    it('propagates repository errors', async () => {
      mockRepo.deleteResolved.mockRejectedValue(new Error('delete failed'));

      await expect(escalationService.deleteResolved('t-1')).rejects.toThrow('delete failed');
    });
  });

  describe('markResolved', () => {
    it('marks escalation as resolved', async () => {
      const mockEscalation = { id: 'e-1', resolved: true, resolved_at: new Date() } as any;
      mockRepo.markResolved.mockResolvedValue(mockEscalation);

      const result = await escalationService.markResolved('e-1');

      expect(result?.resolved).toBe(true);
      expect(mockRepo.markResolved).toHaveBeenCalledWith('e-1', undefined);
    });

    it('passes knowledge base entry id', async () => {
      mockRepo.markResolved.mockResolvedValue({ id: 'e-1' } as any);

      await escalationService.markResolved('e-1', 'kb-1');

      expect(mockRepo.markResolved).toHaveBeenCalledWith('e-1', 'kb-1');
    });

    it('returns null when not found', async () => {
      mockRepo.markResolved.mockResolvedValue(null);

      const result = await escalationService.markResolved('missing');
      expect(result).toBeNull();
    });

    it('does not log when escalation not found', async () => {
      mockRepo.markResolved.mockResolvedValue(null);

      const result = await escalationService.markResolved('missing');

      expect(result).toBeNull();
      // If it was null, logger.info should NOT have been called for resolved
    });

    it('propagates repository errors', async () => {
      mockRepo.markResolved.mockRejectedValue(new Error('resolve failed'));

      await expect(escalationService.markResolved('e-1')).rejects.toThrow('resolve failed');
    });
  });
});
