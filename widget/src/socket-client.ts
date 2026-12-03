import { io, Socket } from 'socket.io-client';
import { ServerMessage, WelcomeEvent, TypingEvent } from './types';

export interface SocketClientOptions {
  serverUrl: string;
  tenantSlug: string;
  sessionId: string;
  onMessage: (msg: ServerMessage) => void;
  onWelcome: (data: WelcomeEvent) => void;
  onTyping: (data: TypingEvent) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onError: (msg: string) => void;
}

export class SocketClient {
  private socket: Socket;

  constructor(private options: SocketClientOptions) {
    this.socket = io(options.serverUrl, {
      auth: {
        tenantSlug: options.tenantSlug,
        sessionId: options.sessionId,
      },
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => options.onConnect());
    this.socket.on('disconnect', () => options.onDisconnect());
    this.socket.on('message', (data: ServerMessage) => options.onMessage(data));
    this.socket.on('welcome', (data: WelcomeEvent) => options.onWelcome(data));
    this.socket.on('typing', (data: TypingEvent) => options.onTyping(data));
    this.socket.on('error', (data: { message: string }) => options.onError(data.message));
  }

  sendMessage(text: string): void {
    this.socket.emit('message', { text, message_type: 'text' });
  }

  disconnect(): void {
    this.socket.disconnect();
  }

  isConnected(): boolean {
    return this.socket.connected;
  }
}
