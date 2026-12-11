import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../../config/logger';
import { tenantService } from '../tenant/tenant.service';
import { webChatService } from './web-chat.service';
import { handleWebChatMessage } from './web.controller';

let io: SocketIOServer | null = null;

export function initializeSocketIO(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    path: '/socket.io/',
  });

  io.on('connection', async (socket: Socket) => {
    const { tenantSlug, sessionId } = socket.handshake.auth as {
      tenantSlug?: string;
      sessionId?: string;
    };

    if (!tenantSlug || !sessionId) {
      logger.warn('Web chat connection rejected: missing tenantSlug or sessionId');
      socket.emit('error', { message: 'Missing tenantSlug or sessionId' });
      socket.disconnect(true);
      return;
    }

    // Validate tenant
    let tenant;
    try {
      tenant = await tenantService.getBySlug(tenantSlug);
    } catch (err) {
      logger.error({ err, tenantSlug }, 'Error loading tenant for web chat');
      socket.emit('error', { message: 'Server error' });
      socket.disconnect(true);
      return;
    }

    if (!tenant) {
      socket.emit('error', { message: 'Invalid tenant' });
      socket.disconnect(true);
      return;
    }

    // Register client and join room
    const room = `web:${tenant.id}:${sessionId}`;
    socket.join(room);
    webChatService.registerClient(tenant.id, sessionId, socket);

    // Store tenant info on socket for later use
    (socket as any).tenantId = tenant.id;
    (socket as any).tenantSlug = tenantSlug;
    (socket as any).sessionId = sessionId;

    logger.info(
      { tenantSlug, sessionId: sessionId.substring(0, 8) },
      'Web chat client connected'
    );

    // Send welcome message
    socket.emit('welcome', {
      text: `Dobrodošli! Kako vam možemo pomoći?`,
    });

    // Handle incoming messages
    socket.on('message', async (data: { text?: string; message_type?: string }) => {
      if (!data?.text || typeof data.text !== 'string' || !data.text.trim()) {
        return;
      }

      const text = data.text.trim();
      if (text.length > 4000) {
        socket.emit('error', { message: 'Message too long' });
        return;
      }

      // Show typing indicator
      socket.emit('typing', { isTyping: true });

      try {
        // Re-fetch tenant to get fresh data (tokens may have been updated)
        const freshTenant = await tenantService.getBySlug(tenantSlug);
        if (!freshTenant) {
          socket.emit('error', { message: 'Tenant no longer available' });
          return;
        }

        await handleWebChatMessage(freshTenant, sessionId, text);
      } catch (err) {
        logger.error({ err, tenantSlug, sessionId: sessionId.substring(0, 8) }, 'Error handling web chat message');
        socket.emit('message', {
          text: 'Došlo je do greške. Molimo pokušajte ponovo.',
          message_type: 'text',
          sender: 'bot',
          timestamp: new Date().toISOString(),
        });
      } finally {
        socket.emit('typing', { isTyping: false });
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      const tid = (socket as any).tenantId;
      const sid = (socket as any).sessionId;
      if (tid && sid) {
        // Only unregister if this socket is still the registered one
        // (prevents race condition where old socket's disconnect removes a newer socket)
        const currentSocket = webChatService.getSocket(tid, sid);
        if (currentSocket === socket) {
          webChatService.unregisterClient(tid, sid);
        }
      }
      logger.debug(
        { tenantSlug, sessionId: sessionId.substring(0, 8) },
        'Web chat client disconnected'
      );
    });
  });

  logger.info('Socket.io initialized for web chat');
  return io;
}

export function getSocketIO(): SocketIOServer | null {
  return io;
}
