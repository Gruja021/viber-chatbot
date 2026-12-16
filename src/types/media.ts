export interface MediaInfo {
  type: string;         // 'picture'|'photo'|'file'|'document'|'video'|'audio'|'voice'|'image'
  url: string | null;   // Direct URL (Viber gives directly; Telegram/WhatsApp need API call)
  fileId?: string;      // Telegram file_id
  mediaId?: string;     // WhatsApp media id
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}
