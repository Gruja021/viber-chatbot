export interface ViberSender {
  id: string;
  name: string;
  avatar?: string;
}

export interface ViberMessage {
  type: string;
  text?: string;
  media?: string;
  thumbnail?: string;
  file_name?: string;
  file_size?: number;
}

export interface ViberWebhookEvent {
  event: string;
  timestamp: number;
  chat_hostname?: string;
  message_token?: number;
  sender?: ViberSender;
  message?: ViberMessage;
  user_id?: string; // for 'unsubscribed' event
}

export function isMessageEvent(payload: ViberWebhookEvent): boolean {
  return payload.event === 'message';
}

export function isConversationStarted(payload: ViberWebhookEvent): boolean {
  return payload.event === 'conversation_started';
}

export function isSubscribed(payload: ViberWebhookEvent): boolean {
  return payload.event === 'subscribed';
}

export function isUnsubscribed(payload: ViberWebhookEvent): boolean {
  return payload.event === 'unsubscribed';
}

export function isWebhookEvent(payload: ViberWebhookEvent): boolean {
  return payload.event === 'webhook';
}

export function getTextContent(payload: ViberWebhookEvent): string | null {
  if (payload.message?.type === 'text' && payload.message.text) {
    return payload.message.text;
  }
  return null;
}

import { MediaInfo } from '../types/media';

const VIBER_MEDIA_TYPES = ['picture', 'file', 'video', 'audio'];

export function getViberMediaInfo(payload: ViberWebhookEvent): MediaInfo | null {
  const message = payload.message;
  if (!message || !VIBER_MEDIA_TYPES.includes(message.type)) {
    return null;
  }

  return {
    type: message.type,
    url: message.media || null,
    fileName: message.file_name,
    fileSize: message.file_size,
  };
}
