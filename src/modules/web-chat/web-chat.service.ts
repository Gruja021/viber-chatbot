import { logger } from '../../config/logger';

/** In-memory map of connected web chat clients: `{tenantId}:{sessionId}` → Socket */
const connectedClients = new Map<string, any>();

function clientKey(tenantId: string, sessionId: string): string {
  return `${tenantId}:${sessionId}`;
}

export const webChatService = {
  registerClient(tenantId: string, sessionId: string, socket: any): void {
    const key = clientKey(tenantId, sessionId);
    connectedClients.set(key, socket);
    logger.debug({ tenantId, sessionId }, 'Web chat client registered');
  },

  unregisterClient(tenantId: string, sessionId: string): void {
    const key = clientKey(tenantId, sessionId);
    connectedClients.delete(key);
    logger.debug({ tenantId, sessionId }, 'Web chat client unregistered');
  },

  getSocket(tenantId: string, sessionId: string): any | null {
    return connectedClients.get(clientKey(tenantId, sessionId)) || null;
  },

  /**
   * Send a message to a web chat client.
   * Used by messenger, Chatwoot webhook forwarding, and agent timeout.
   */
  sendMessage(tenantId: string, sessionId: string, text: string, senderType: 'bot' | 'agent'): boolean {
    const socket = this.getSocket(tenantId, sessionId);
    if (!socket) {
      logger.warn({ tenantId, sessionId }, 'Web chat client not connected, cannot deliver message');
      return false;
    }

    socket.emit('message', {
      text,
      message_type: 'text',
      sender: senderType,
      timestamp: new Date().toISOString(),
    });
    return true;
  },

  getConnectedCount(): number {
    return connectedClients.size;
  },
};
