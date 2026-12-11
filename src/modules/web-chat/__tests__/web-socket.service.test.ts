import { tenantService } from '../../tenant/tenant.service';
import { webChatService } from '../web-chat.service';
import { handleWebChatMessage } from '../web.controller';

jest.mock('../../tenant/tenant.service');
jest.mock('../web-chat.service');
jest.mock('../web.controller');

const mockTenantService = tenantService as jest.Mocked<typeof tenantService>;
const mockWebChatService = webChatService as jest.Mocked<typeof webChatService>;
const mockHandleWebChatMessage = handleWebChatMessage as jest.MockedFunction<typeof handleWebChatMessage>;

// Mock socket.io Server
let connectionHandler: (socket: any) => Promise<void>;

jest.mock('socket.io', () => {
  return {
    Server: jest.fn().mockImplementation(() => ({
      on: jest.fn().mockImplementation((event: string, handler: any) => {
        if (event === 'connection') {
          connectionHandler = handler;
        }
      }),
    })),
  };
});

import { initializeSocketIO, getSocketIO } from '../web-socket.service';

function makeSocket(auth: Record<string, any> = {}) {
  const eventHandlers: Record<string, Function> = {};
  const socket: any = {
    handshake: { auth },
    emit: jest.fn(),
    join: jest.fn(),
    disconnect: jest.fn(),
    on: jest.fn().mockImplementation((event: string, handler: Function) => {
      eventHandlers[event] = handler;
    }),
  };
  // Helper to trigger events on this socket
  socket._trigger = (event: string, ...args: any[]) => {
    if (eventHandlers[event]) return eventHandlers[event](...args);
  };
  return socket;
}

const mockTenant = {
  id: 'tenant-1',
  slug: 'test-shop',
  firm_name: 'Test Shop',
  viber_auth_token: null,
  telegram_bot_token: null,
};

const mockHttpServer = {} as any;

describe('web-socket.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    initializeSocketIO(mockHttpServer);
  });

  describe('initializeSocketIO', () => {
    it('returns a SocketIO server instance', () => {
      const io = initializeSocketIO(mockHttpServer);
      expect(io).toBeDefined();
    });

    it('getSocketIO returns the initialized server', () => {
      const io = initializeSocketIO(mockHttpServer);
      expect(getSocketIO()).toBe(io);
    });
  });

  // ---- Connection auth validation ----
  describe('connection auth validation', () => {
    it('rejects connection when tenantSlug is missing', async () => {
      const socket = makeSocket({ sessionId: 'sess-1' });
      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Missing tenantSlug or sessionId' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });

    it('rejects connection when sessionId is missing', async () => {
      const socket = makeSocket({ tenantSlug: 'test-shop' });
      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Missing tenantSlug or sessionId' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });

    it('rejects connection when both are missing', async () => {
      const socket = makeSocket({});
      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Missing tenantSlug or sessionId' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });

    it('rejects connection when tenantSlug is empty string', async () => {
      const socket = makeSocket({ tenantSlug: '', sessionId: 'sess-1' });
      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Missing tenantSlug or sessionId' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });

    it('rejects connection when sessionId is empty string', async () => {
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: '' });
      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Missing tenantSlug or sessionId' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });
  });

  // ---- Tenant validation ----
  describe('tenant validation', () => {
    it('rejects connection for non-existent tenant', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);
      const socket = makeSocket({ tenantSlug: 'nonexistent', sessionId: 'sess-1' });

      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Invalid tenant' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(mockWebChatService.registerClient).not.toHaveBeenCalled();
    });

    it('handles tenantService.getBySlug throwing error', async () => {
      mockTenantService.getBySlug.mockRejectedValue(new Error('DB connection failed'));
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-1' });

      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Server error' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });
  });

  // ---- Successful connection ----
  describe('successful connection', () => {
    beforeEach(() => {
      mockTenantService.getBySlug.mockResolvedValue(mockTenant as any);
    });

    it('registers client and joins room', async () => {
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(socket);

      expect(socket.join).toHaveBeenCalledWith('web:tenant-1:sess-123');
      expect(mockWebChatService.registerClient).toHaveBeenCalledWith('tenant-1', 'sess-123', socket);
    });

    it('stores tenant info on socket object', async () => {
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(socket);

      expect(socket.tenantId).toBe('tenant-1');
      expect(socket.tenantSlug).toBe('test-shop');
      expect(socket.sessionId).toBe('sess-123');
    });

    it('sends welcome message', async () => {
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(socket);

      expect(socket.emit).toHaveBeenCalledWith('welcome', {
        text: expect.stringContaining('Dobrodošli'),
      });
    });

    it('registers message and disconnect event handlers', async () => {
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(socket);

      expect(socket.on).toHaveBeenCalledWith('message', expect.any(Function));
      expect(socket.on).toHaveBeenCalledWith('disconnect', expect.any(Function));
    });
  });

  // ---- Message handling ----
  describe('message handling', () => {
    let socket: any;

    beforeEach(async () => {
      mockTenantService.getBySlug.mockResolvedValue(mockTenant as any);
      mockHandleWebChatMessage.mockResolvedValue();
      socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(socket);
      jest.clearAllMocks(); // clear connection-related calls
      mockTenantService.getBySlug.mockResolvedValue(mockTenant as any);
    });

    it('processes valid text message', async () => {
      await socket._trigger('message', { text: 'Hello', message_type: 'text' });

      expect(mockHandleWebChatMessage).toHaveBeenCalledWith(mockTenant, 'sess-123', 'Hello');
    });

    it('shows typing indicator before processing and clears after', async () => {
      await socket._trigger('message', { text: 'Hi' });

      expect(socket.emit).toHaveBeenCalledWith('typing', { isTyping: true });
      expect(socket.emit).toHaveBeenCalledWith('typing', { isTyping: false });
    });

    it('trims whitespace from message text', async () => {
      await socket._trigger('message', { text: '  Hello World  ' });

      expect(mockHandleWebChatMessage).toHaveBeenCalledWith(mockTenant, 'sess-123', 'Hello World');
    });

    it('ignores empty text', async () => {
      await socket._trigger('message', { text: '' });
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('ignores null text', async () => {
      await socket._trigger('message', { text: null });
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('ignores undefined text', async () => {
      await socket._trigger('message', {});
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('ignores whitespace-only text', async () => {
      await socket._trigger('message', { text: '   ' });
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('ignores non-string text', async () => {
      await socket._trigger('message', { text: 123 });
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('ignores null data', async () => {
      await socket._trigger('message', null);
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('ignores undefined data', async () => {
      await socket._trigger('message', undefined);
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('rejects message longer than 4000 characters', async () => {
      const longText = 'a'.repeat(4001);
      await socket._trigger('message', { text: longText });

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Message too long' });
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('accepts message of exactly 4000 characters', async () => {
      const exactText = 'a'.repeat(4000);
      await socket._trigger('message', { text: exactText });

      expect(mockHandleWebChatMessage).toHaveBeenCalledWith(mockTenant, 'sess-123', exactText);
    });

    it('re-fetches tenant for fresh data on each message', async () => {
      await socket._trigger('message', { text: 'First' });
      await socket._trigger('message', { text: 'Second' });

      expect(mockTenantService.getBySlug).toHaveBeenCalledTimes(2);
      expect(mockTenantService.getBySlug).toHaveBeenCalledWith('test-shop');
    });

    it('handles tenant deleted mid-session (getBySlug returns null)', async () => {
      mockTenantService.getBySlug.mockResolvedValue(null);

      await socket._trigger('message', { text: 'Hello' });

      expect(socket.emit).toHaveBeenCalledWith('error', { message: 'Tenant no longer available' });
      expect(mockHandleWebChatMessage).not.toHaveBeenCalled();
    });

    it('sends error message when handleWebChatMessage throws', async () => {
      mockHandleWebChatMessage.mockRejectedValue(new Error('AI service down'));

      await socket._trigger('message', { text: 'Hello' });

      expect(socket.emit).toHaveBeenCalledWith('message', expect.objectContaining({
        text: expect.stringContaining('greške'),
        sender: 'bot',
        message_type: 'text',
      }));
    });

    it('clears typing indicator even when handler throws', async () => {
      mockHandleWebChatMessage.mockRejectedValue(new Error('Some error'));

      await socket._trigger('message', { text: 'Hello' });

      // typing false should still be called (finally block)
      const typingCalls = socket.emit.mock.calls.filter(
        (c: any[]) => c[0] === 'typing' && c[1]?.isTyping === false
      );
      expect(typingCalls.length).toBeGreaterThanOrEqual(1);
    });
  });

  // ---- Disconnect ----
  describe('disconnect handling', () => {
    it('unregisters client on disconnect when socket is still the registered one', async () => {
      mockTenantService.getBySlug.mockResolvedValue(mockTenant as any);
      const socket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(socket);
      jest.clearAllMocks();

      // getSocket returns this socket — it's still the registered one
      mockWebChatService.getSocket.mockReturnValue(socket);

      await socket._trigger('disconnect');

      expect(mockWebChatService.unregisterClient).toHaveBeenCalledWith('tenant-1', 'sess-123');
    });

    it('does not unregister when a newer socket has replaced this one', async () => {
      mockTenantService.getBySlug.mockResolvedValue(mockTenant as any);
      const oldSocket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      await connectionHandler(oldSocket);
      jest.clearAllMocks();

      // A newer socket has replaced this one in the registry
      const newerSocket = makeSocket({ tenantSlug: 'test-shop', sessionId: 'sess-123' });
      mockWebChatService.getSocket.mockReturnValue(newerSocket);

      await oldSocket._trigger('disconnect');

      expect(mockWebChatService.unregisterClient).not.toHaveBeenCalled();
    });

    it('handles disconnect gracefully when socket has no tenant/session info', async () => {
      // Simulate a scenario where disconnect fires but tenantId/sessionId aren't set
      mockTenantService.getBySlug.mockResolvedValue(null);
      const socket = makeSocket({ tenantSlug: 'nonexistent', sessionId: 'sess-1' });
      await connectionHandler(socket);

      // Socket was disconnected during connection validation, but let's verify
      // no unregisterClient was called during the rejection flow
      expect(mockWebChatService.unregisterClient).not.toHaveBeenCalled();
    });
  });
});
