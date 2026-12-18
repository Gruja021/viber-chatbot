export interface MediaInfo {
  type: string;              // 'picture'|'photo'|'file'|'document'|'video'|'audio'|'voice'|'image'
  url: string | null;        // Sanitized URL — safe for DB storage
  downloadUrl?: string | null; // Raw URL for downloading — NEVER stored in DB
  fileId?: string;           // Telegram file_id
  mediaId?: string;          // WhatsApp media id
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}
