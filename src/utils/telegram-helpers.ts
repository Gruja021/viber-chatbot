export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
}

export interface TelegramChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TelegramPhotoSize {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  file_size?: number;
}

export interface TelegramDocument {
  file_id: string;
  file_unique_id: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

export interface TelegramAudio {
  file_id: string;
  file_unique_id: string;
  duration: number;
  mime_type?: string;
  file_size?: number;
  file_name?: string;
}

export interface TelegramVideo {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  duration: number;
  mime_type?: string;
  file_size?: number;
}

export interface TelegramVoice {
  file_id: string;
  file_unique_id: string;
  duration: number;
  mime_type?: string;
  file_size?: number;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  date: number;
  text?: string;
  photo?: TelegramPhotoSize[];
  document?: TelegramDocument;
  audio?: TelegramAudio;
  video?: TelegramVideo;
  voice?: TelegramVoice;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

export function isTelegramTextMessage(update: TelegramUpdate): boolean {
  return !!update.message?.text && !!update.message?.from;
}

export function getTelegramTextContent(update: TelegramUpdate): string | null {
  if (update.message?.text) {
    return update.message.text;
  }
  return null;
}

export function getTelegramSenderName(message: TelegramMessage): string {
  const from = message.from;
  if (!from) return 'Unknown';
  const parts = [from.first_name];
  if (from.last_name) parts.push(from.last_name);
  return parts.join(' ');
}

import { MediaInfo } from '../types/media';

export function isTelegramMediaMessage(update: TelegramUpdate): boolean {
  const msg = update.message;
  if (!msg) return false;
  return !!((msg.photo && msg.photo.length > 0) || msg.document || msg.audio || msg.video || msg.voice);
}

export function getTelegramMediaInfo(update: TelegramUpdate): MediaInfo | null {
  const msg = update.message;
  if (!msg) return null;

  if (msg.photo && msg.photo.length > 0) {
    const largest = msg.photo[msg.photo.length - 1];
    return {
      type: 'photo',
      url: null,
      fileId: largest.file_id,
      fileSize: largest.file_size,
    };
  }

  if (msg.document) {
    return {
      type: 'document',
      url: null,
      fileId: msg.document.file_id,
      fileName: msg.document.file_name,
      fileSize: msg.document.file_size,
      mimeType: msg.document.mime_type,
    };
  }

  if (msg.video) {
    return {
      type: 'video',
      url: null,
      fileId: msg.video.file_id,
      fileSize: msg.video.file_size,
      mimeType: msg.video.mime_type,
    };
  }

  if (msg.audio) {
    return {
      type: 'audio',
      url: null,
      fileId: msg.audio.file_id,
      fileName: msg.audio.file_name,
      fileSize: msg.audio.file_size,
      mimeType: msg.audio.mime_type,
    };
  }

  if (msg.voice) {
    return {
      type: 'voice',
      url: null,
      fileId: msg.voice.file_id,
      fileSize: msg.voice.file_size,
      mimeType: msg.voice.mime_type,
    };
  }

  return null;
}
