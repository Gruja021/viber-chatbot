import { webChatService } from '../web-chat.service';

describe('web-chat.service', () => {
  beforeEach(() => {
    // Clean up any registered clients between tests
    // We'll register and unregister manually
  });

  describe('registerClient / unregisterClient', () => {
    it('registers a client and makes it retrievable', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'sess1', mockSocket);

      expect(webChatService.getSocket('t1', 'sess1')).toBe(mockSocket);

      // Cleanup
      webChatService.unregisterClient('t1', 'sess1');
    });

    it('returns null for unregistered client', () => {
      expect(webChatService.getSocket('t1', 'unknown')).toBeNull();
    });

    it('unregisters client correctly', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'sess2', mockSocket);
      webChatService.unregisterClient('t1', 'sess2');

      expect(webChatService.getSocket('t1', 'sess2')).toBeNull();
    });
  });

  describe('sendMessage', () => {
    it('emits message event to connected socket', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'sess3', mockSocket);

      const result = webChatService.sendMessage('t1', 'sess3', 'Hello', 'bot');

      expect(result).toBe(true);
      expect(mockSocket.emit).toHaveBeenCalledWith('message', expect.objectContaining({
        text: 'Hello',
        message_type: 'text',
        sender: 'bot',
        timestamp: expect.any(String),
      }));

      webChatService.unregisterClient('t1', 'sess3');
    });

    it('emits with agent sender type', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'sess4', mockSocket);

      webChatService.sendMessage('t1', 'sess4', 'Agent reply', 'agent');

      expect(mockSocket.emit).toHaveBeenCalledWith('message', expect.objectContaining({
        sender: 'agent',
      }));

      webChatService.unregisterClient('t1', 'sess4');
    });

    it('returns false when client is not connected', () => {
      const result = webChatService.sendMessage('t1', 'nonexistent', 'Hello', 'bot');
      expect(result).toBe(false);
    });
  });

  describe('cross-tenant isolation', () => {
    it('same sessionId on different tenants are separate clients', () => {
      const socket1 = { emit: jest.fn() };
      const socket2 = { emit: jest.fn() };

      webChatService.registerClient('tenant-A', 'shared-session', socket1);
      webChatService.registerClient('tenant-B', 'shared-session', socket2);

      expect(webChatService.getSocket('tenant-A', 'shared-session')).toBe(socket1);
      expect(webChatService.getSocket('tenant-B', 'shared-session')).toBe(socket2);

      webChatService.sendMessage('tenant-A', 'shared-session', 'Hello A', 'bot');
      expect(socket1.emit).toHaveBeenCalledTimes(1);
      expect(socket2.emit).not.toHaveBeenCalled();

      webChatService.unregisterClient('tenant-A', 'shared-session');
      webChatService.unregisterClient('tenant-B', 'shared-session');
    });

    it('unregistering one tenant does not affect another', () => {
      const socket1 = { emit: jest.fn() };
      const socket2 = { emit: jest.fn() };

      webChatService.registerClient('t-X', 'sess-1', socket1);
      webChatService.registerClient('t-Y', 'sess-1', socket2);

      webChatService.unregisterClient('t-X', 'sess-1');

      expect(webChatService.getSocket('t-X', 'sess-1')).toBeNull();
      expect(webChatService.getSocket('t-Y', 'sess-1')).toBe(socket2);

      webChatService.unregisterClient('t-Y', 'sess-1');
    });
  });

  describe('registerClient edge cases', () => {
    it('replaces existing socket when re-registering same client', () => {
      const oldSocket = { emit: jest.fn() };
      const newSocket = { emit: jest.fn() };

      webChatService.registerClient('t1', 're-reg', oldSocket);
      webChatService.registerClient('t1', 're-reg', newSocket);

      expect(webChatService.getSocket('t1', 're-reg')).toBe(newSocket);

      webChatService.sendMessage('t1', 're-reg', 'Hello', 'bot');
      expect(newSocket.emit).toHaveBeenCalledTimes(1);
      expect(oldSocket.emit).not.toHaveBeenCalled();

      webChatService.unregisterClient('t1', 're-reg');
    });
  });

  describe('unregisterClient edge cases', () => {
    it('does not throw when unregistering non-existent client', () => {
      expect(() => {
        webChatService.unregisterClient('nonexistent', 'nonexistent');
      }).not.toThrow();
    });

    it('double unregister does not throw', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'double-unreg', mockSocket);
      webChatService.unregisterClient('t1', 'double-unreg');

      expect(() => {
        webChatService.unregisterClient('t1', 'double-unreg');
      }).not.toThrow();
    });
  });

  describe('sendMessage edge cases', () => {
    it('includes ISO timestamp in message payload', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'ts-test', mockSocket);

      webChatService.sendMessage('t1', 'ts-test', 'Test', 'bot');

      const payload = mockSocket.emit.mock.calls[0][1];
      expect(() => new Date(payload.timestamp)).not.toThrow();
      expect(new Date(payload.timestamp).toISOString()).toBe(payload.timestamp);

      webChatService.unregisterClient('t1', 'ts-test');
    });

    it('includes message_type text in payload', () => {
      const mockSocket = { emit: jest.fn() };
      webChatService.registerClient('t1', 'mt-test', mockSocket);

      webChatService.sendMessage('t1', 'mt-test', 'Test', 'agent');

      const payload = mockSocket.emit.mock.calls[0][1];
      expect(payload.message_type).toBe('text');

      webChatService.unregisterClient('t1', 'mt-test');
    });
  });

  describe('getConnectedCount', () => {
    it('tracks number of connected clients', () => {
      const initial = webChatService.getConnectedCount();
      const mockSocket = { emit: jest.fn() };

      webChatService.registerClient('t1', 'count1', mockSocket);
      expect(webChatService.getConnectedCount()).toBe(initial + 1);

      webChatService.registerClient('t1', 'count2', mockSocket);
      expect(webChatService.getConnectedCount()).toBe(initial + 2);

      webChatService.unregisterClient('t1', 'count1');
      webChatService.unregisterClient('t1', 'count2');
      expect(webChatService.getConnectedCount()).toBe(initial);
    });

    it('re-registering same client does not increase count', () => {
      const initial = webChatService.getConnectedCount();
      const socket1 = { emit: jest.fn() };
      const socket2 = { emit: jest.fn() };

      webChatService.registerClient('t1', 'same-client', socket1);
      expect(webChatService.getConnectedCount()).toBe(initial + 1);

      webChatService.registerClient('t1', 'same-client', socket2);
      expect(webChatService.getConnectedCount()).toBe(initial + 1);

      webChatService.unregisterClient('t1', 'same-client');
    });
  });
});
