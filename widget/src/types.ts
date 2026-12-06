export interface WidgetConfig {
  tenantSlug: string;
  dataColor: string | null;
  firmName: string;
  widgetColor: string;
  bottomOffset: number | null;
}

export interface ChatMessage {
  text: string;
  message_type: 'text' | 'image' | 'file';
  sender: 'user' | 'bot' | 'agent';
  timestamp: string;
}

export interface ServerMessage {
  text: string;
  message_type: string;
  sender: 'bot' | 'agent';
  timestamp: string;
}

export interface WelcomeEvent {
  text: string;
}

export interface TypingEvent {
  isTyping: boolean;
}
