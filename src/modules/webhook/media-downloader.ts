import axios from 'axios';
import { logger } from '../../config/logger';
import { MediaInfo } from '../../types/media';
import { telegramService } from './telegram.service';
import { whatsappService } from './whatsapp.service';

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

/**
 * SSRF guard — only allow downloads from known platform CDN origins.
 * Uses proper URL parsing to prevent bypass via case tricks, subdomain
 * suffix attacks (e.g. lookaside.fbsbx.com.evil.com), or userinfo
 * injection (e.g. lookaside.fbsbx.com@evil.com).
 */
export function isAllowedDownloadUrl(url: string, platform: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;

  const hostname = parsed.hostname.toLowerCase();

  if (platform === 'viber') {
    return hostname === 'dl-media.viber.com' || hostname === 'dl.viber.com';
  } else if (platform === 'telegram') {
    return hostname === 'api.telegram.org';
  } else if (platform === 'whatsapp') {
    // Meta CDN: lookaside.fbsbx.com, scontent-*.fbcdn.net, media-*.fbcdn.net
    return hostname === 'lookaside.fbsbx.com' || hostname.endsWith('.fbcdn.net');
  }

  return false;
}

export interface DownloadedMedia {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  fileSize: number;
}

function inferFileName(mediaInfo: MediaInfo): string {
  if (mediaInfo.fileName) return mediaInfo.fileName;

  const ext = mimeToExtension(mediaInfo.mimeType || '') || typeToExtension(mediaInfo.type);
  return `media_${Date.now()}.${ext}`;
}

function mimeToExtension(mimeType: string): string | null {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'application/pdf': 'pdf',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  };
  return map[mimeType] || null;
}

function typeToExtension(type: string): string {
  const map: Record<string, string> = {
    picture: 'jpg',
    photo: 'jpg',
    image: 'jpg',
    video: 'mp4',
    audio: 'mp3',
    voice: 'ogg',
    file: 'bin',
    document: 'bin',
  };
  return map[type] || 'bin';
}

async function downloadFromUrl(url: string, headers?: Record<string, string>): Promise<Buffer> {
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    maxContentLength: MAX_FILE_SIZE,
    maxBodyLength: MAX_FILE_SIZE,
    timeout: 30000,
    maxRedirects: 0, // Prevent redirect-based SSRF bypass
    headers,
  });
  return Buffer.from(response.data);
}

export async function downloadMedia(
  platform: 'viber' | 'telegram' | 'whatsapp' | 'web',
  mediaInfo: MediaInfo,
  tenant: { telegram_bot_token?: string | null; whatsapp_access_token?: string | null }
): Promise<DownloadedMedia | null> {
  try {
    let buffer: Buffer | null = null;
    let mimeType = mediaInfo.mimeType || 'application/octet-stream';

    if (platform === 'viber') {
      const url = mediaInfo.downloadUrl || mediaInfo.url;
      if (!url) return null;
      if (!isAllowedDownloadUrl(url, platform)) {
        logger.warn({ platform, url }, 'Blocked media download from disallowed URL');
        return null;
      }
      buffer = await downloadFromUrl(url);
    } else if (platform === 'telegram') {
      // Try downloadUrl first (raw URL with token), fallback to getFileUrl
      let url = mediaInfo.downloadUrl;
      if (!url && mediaInfo.fileId && tenant.telegram_bot_token) {
        url = await telegramService.getFileUrl(tenant.telegram_bot_token, mediaInfo.fileId);
      }
      if (!url) return null;
      if (!isAllowedDownloadUrl(url, platform)) {
        logger.warn({ platform, url }, 'Blocked media download from disallowed URL');
        return null;
      }
      buffer = await downloadFromUrl(url);
    } else if (platform === 'whatsapp') {
      if (!mediaInfo.mediaId || !tenant.whatsapp_access_token) return null;
      const url = await whatsappService.getMediaUrl(tenant.whatsapp_access_token, mediaInfo.mediaId);
      if (!url) return null;
      if (!isAllowedDownloadUrl(url, platform)) {
        logger.warn({ platform, url }, 'Blocked media download from disallowed URL');
        return null;
      }
      buffer = await downloadFromUrl(url, {
        Authorization: `Bearer ${tenant.whatsapp_access_token}`,
      });
    } else {
      return null;
    }

    if (!buffer || buffer.length === 0) return null;

    if (buffer.length > MAX_FILE_SIZE) {
      logger.warn(
        { platform, fileSize: buffer.length, maxSize: MAX_FILE_SIZE },
        'Downloaded media exceeds size limit, discarding'
      );
      return null;
    }

    // Detect mime type from response if not provided
    if (mimeType === 'application/octet-stream') {
      mimeType = detectMimeFromBuffer(buffer) || mimeType;
    }

    return {
      buffer,
      mimeType,
      fileName: inferFileName(mediaInfo),
      fileSize: buffer.length,
    };
  } catch (err) {
    logger.warn(
      { err, platform, mediaType: mediaInfo.type },
      'Failed to download media, will fallback to text'
    );
    return null;
  }
}

function detectMimeFromBuffer(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;

  // JPEG
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return 'image/jpeg';
  // PNG
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return 'image/png';
  // GIF
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif';
  // PDF
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) return 'application/pdf';
  // WebP (RIFF....WEBP)
  if (buffer.length >= 12 && buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[8] === 0x57 && buffer[9] === 0x45) return 'image/webp';

  return null;
}
