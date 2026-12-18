import axios from 'axios';
import { downloadMedia, isAllowedDownloadUrl } from '../media-downloader';
import { telegramService } from '../telegram.service';
import { whatsappService } from '../whatsapp.service';
import { MediaInfo } from '../../../types/media';

jest.mock('axios');
jest.mock('../telegram.service');
jest.mock('../whatsapp.service');

const mockAxios = axios as jest.Mocked<typeof axios>;
const mockTelegramService = telegramService as jest.Mocked<typeof telegramService>;
const mockWhatsappService = whatsappService as jest.Mocked<typeof whatsappService>;

const jpegBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, ...Array(100).fill(0)]);
const pngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47, ...Array(100).fill(0)]);

describe('media-downloader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Viber download', () => {
    it('downloads from Viber URL', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = {
        type: 'picture',
        url: 'https://dl.viber.com/image.jpg',
        mimeType: 'image/jpeg',
        fileName: 'photo.jpg',
      };

      const result = await downloadMedia('viber', mediaInfo, {});
      expect(result).not.toBeNull();
      expect(result!.buffer).toEqual(jpegBuffer);
      expect(result!.mimeType).toBe('image/jpeg');
      expect(result!.fileName).toBe('photo.jpg');
      expect(mockAxios.get).toHaveBeenCalledWith('https://dl.viber.com/image.jpg', expect.any(Object));
    });

    it('prefers downloadUrl over url for Viber', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = {
        type: 'picture',
        url: 'https://dl-media.viber.com/sanitized-url',
        downloadUrl: 'https://dl.viber.com/raw-image.jpg',
      };

      await downloadMedia('viber', mediaInfo, {});
      expect(mockAxios.get).toHaveBeenCalledWith('https://dl.viber.com/raw-image.jpg', expect.any(Object));
    });

    it('returns null when no URL available for Viber', async () => {
      const mediaInfo: MediaInfo = { type: 'picture', url: null };
      const result = await downloadMedia('viber', mediaInfo, {});
      expect(result).toBeNull();
    });
  });

  describe('Telegram download', () => {
    it('downloads from Telegram downloadUrl', async () => {
      mockAxios.get.mockResolvedValue({ data: pngBuffer });

      const mediaInfo: MediaInfo = {
        type: 'photo',
        url: '[Telegram file: photos/file_0.jpg]',
        downloadUrl: 'https://api.telegram.org/file/botTOKEN/photos/file_0.jpg',
        fileId: 'tg-123',
        mimeType: 'image/png',
      };

      const result = await downloadMedia('telegram', mediaInfo, { telegram_bot_token: 'TOKEN' });
      expect(result).not.toBeNull();
      expect(result!.buffer).toEqual(pngBuffer);
      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://api.telegram.org/file/botTOKEN/photos/file_0.jpg',
        expect.any(Object)
      );
    });

    it('falls back to getFileUrl when no downloadUrl', async () => {
      mockTelegramService.getFileUrl.mockResolvedValue('https://api.telegram.org/file/botTOKEN/docs/file.pdf');
      mockAxios.get.mockResolvedValue({ data: Buffer.from([0x25, 0x50, 0x44, 0x46, ...Array(50).fill(0)]) });

      const mediaInfo: MediaInfo = {
        type: 'document',
        url: null,
        fileId: 'tg-456',
      };

      const result = await downloadMedia('telegram', mediaInfo, { telegram_bot_token: 'TOKEN' });
      expect(result).not.toBeNull();
      expect(mockTelegramService.getFileUrl).toHaveBeenCalledWith('TOKEN', 'tg-456');
    });

    it('returns null when no fileId and no downloadUrl for Telegram', async () => {
      const mediaInfo: MediaInfo = { type: 'photo', url: null };
      const result = await downloadMedia('telegram', mediaInfo, { telegram_bot_token: 'TOKEN' });
      expect(result).toBeNull();
    });
  });

  describe('WhatsApp download', () => {
    it('downloads from WhatsApp using media ID', async () => {
      mockWhatsappService.getMediaUrl.mockResolvedValue('https://lookaside.fbsbx.com/media/download');
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = {
        type: 'image',
        url: null,
        mediaId: 'wa-789',
        mimeType: 'image/jpeg',
      };

      const result = await downloadMedia('whatsapp', mediaInfo, { whatsapp_access_token: 'WA_TOKEN' });
      expect(result).not.toBeNull();
      expect(mockWhatsappService.getMediaUrl).toHaveBeenCalledWith('WA_TOKEN', 'wa-789');
      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://lookaside.fbsbx.com/media/download',
        expect.objectContaining({
          headers: { Authorization: 'Bearer WA_TOKEN' },
        })
      );
    });

    it('returns null when no access token for WhatsApp', async () => {
      const mediaInfo: MediaInfo = { type: 'image', url: null, mediaId: 'wa-789' };
      const result = await downloadMedia('whatsapp', mediaInfo, { whatsapp_access_token: null });
      expect(result).toBeNull();
    });

    it('returns null when getMediaUrl returns null', async () => {
      mockWhatsappService.getMediaUrl.mockResolvedValue(null);
      const mediaInfo: MediaInfo = { type: 'image', url: null, mediaId: 'wa-789' };
      const result = await downloadMedia('whatsapp', mediaInfo, { whatsapp_access_token: 'WA_TOKEN' });
      expect(result).toBeNull();
    });
  });

  describe('error handling', () => {
    it('returns null on network error', async () => {
      mockAxios.get.mockRejectedValue(new Error('Network error'));

      const mediaInfo: MediaInfo = {
        type: 'picture',
        url: 'https://dl.viber.com/image.jpg',
      };

      const result = await downloadMedia('viber', mediaInfo, {});
      expect(result).toBeNull();
    });

    it('returns null for empty buffer', async () => {
      mockAxios.get.mockResolvedValue({ data: Buffer.alloc(0) });

      const mediaInfo: MediaInfo = {
        type: 'picture',
        url: 'https://dl.viber.com/image.jpg',
      };

      const result = await downloadMedia('viber', mediaInfo, {});
      expect(result).toBeNull();
    });

    it('returns null for unsupported platform', async () => {
      const mediaInfo: MediaInfo = { type: 'picture', url: 'https://dl.viber.com/img.jpg' };
      const result = await downloadMedia('web', mediaInfo, {});
      expect(result).toBeNull();
    });
  });

  describe('mime type detection', () => {
    it('detects JPEG from buffer when mimeType not provided', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = { type: 'picture', url: 'https://dl.viber.com/img' };
      const result = await downloadMedia('viber', mediaInfo, {});

      expect(result).not.toBeNull();
      expect(result!.mimeType).toBe('image/jpeg');
    });

    it('detects PNG from buffer when mimeType not provided', async () => {
      mockAxios.get.mockResolvedValue({ data: pngBuffer });

      const mediaInfo: MediaInfo = { type: 'picture', url: 'https://dl.viber.com/img' };
      const result = await downloadMedia('viber', mediaInfo, {});

      expect(result).not.toBeNull();
      expect(result!.mimeType).toBe('image/png');
    });

    it('uses provided mimeType when available', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = { type: 'picture', url: 'https://dl.viber.com/img', mimeType: 'image/webp' };
      const result = await downloadMedia('viber', mediaInfo, {});

      expect(result).not.toBeNull();
      expect(result!.mimeType).toBe('image/webp');
    });
  });

  describe('SSRF protection — isAllowedDownloadUrl', () => {
    it('allows Viber CDN URLs', () => {
      expect(isAllowedDownloadUrl('https://dl-media.viber.com/1/share/image.jpg', 'viber')).toBe(true);
      expect(isAllowedDownloadUrl('https://dl.viber.com/1/share/image.jpg', 'viber')).toBe(true);
    });

    it('allows Telegram API URLs', () => {
      expect(isAllowedDownloadUrl('https://api.telegram.org/file/bot123/photo.jpg', 'telegram')).toBe(true);
    });

    it('allows WhatsApp/Facebook CDN URLs', () => {
      expect(isAllowedDownloadUrl('https://lookaside.fbsbx.com/media/123', 'whatsapp')).toBe(true);
      expect(isAllowedDownloadUrl('https://scontent.fxyz1-1.fna.fbcdn.net/v/file', 'whatsapp')).toBe(true);
      expect(isAllowedDownloadUrl('https://media.fxyz1-1.fna.fbcdn.net/v/file', 'whatsapp')).toBe(true);
    });

    it('rejects arbitrary URLs', () => {
      expect(isAllowedDownloadUrl('http://evil.com/ssrf', 'viber')).toBe(false);
      expect(isAllowedDownloadUrl('https://internal-service:8080/secret', 'telegram')).toBe(false);
      expect(isAllowedDownloadUrl('http://169.254.169.254/metadata', 'whatsapp')).toBe(false);
    });

    it('rejects cross-platform URLs', () => {
      expect(isAllowedDownloadUrl('https://api.telegram.org/file/bot123/photo.jpg', 'viber')).toBe(false);
      expect(isAllowedDownloadUrl('https://dl.viber.com/image.jpg', 'telegram')).toBe(false);
    });

    it('rejects unknown platforms', () => {
      expect(isAllowedDownloadUrl('https://example.com/file', 'web')).toBe(false);
    });

    it('handles case-insensitive hostnames', () => {
      expect(isAllowedDownloadUrl('https://DL.VIBER.COM/image.jpg', 'viber')).toBe(true);
      expect(isAllowedDownloadUrl('https://Api.Telegram.Org/file/bot123/photo.jpg', 'telegram')).toBe(true);
      expect(isAllowedDownloadUrl('https://LOOKASIDE.FBSBX.COM/media/123', 'whatsapp')).toBe(true);
    });

    it('rejects subdomain suffix attacks', () => {
      expect(isAllowedDownloadUrl('https://lookaside.fbsbx.com.evil.com/file', 'whatsapp')).toBe(false);
      expect(isAllowedDownloadUrl('https://scontent.fna.fbcdn.net.evil.com/file', 'whatsapp')).toBe(false);
      expect(isAllowedDownloadUrl('https://dl.viber.com.evil.com/image', 'viber')).toBe(false);
      expect(isAllowedDownloadUrl('https://api.telegram.org.evil.com/file', 'telegram')).toBe(false);
    });

    it('rejects userinfo injection', () => {
      expect(isAllowedDownloadUrl('https://dl.viber.com@evil.com/image', 'viber')).toBe(false);
      expect(isAllowedDownloadUrl('https://api.telegram.org@evil.com/file', 'telegram')).toBe(false);
    });

    it('rejects http:// even with valid hostnames', () => {
      expect(isAllowedDownloadUrl('http://dl.viber.com/image.jpg', 'viber')).toBe(false);
      expect(isAllowedDownloadUrl('http://api.telegram.org/file/bot/photo', 'telegram')).toBe(false);
      expect(isAllowedDownloadUrl('http://lookaside.fbsbx.com/media', 'whatsapp')).toBe(false);
    });

    it('rejects invalid URLs gracefully', () => {
      expect(isAllowedDownloadUrl('not-a-url', 'viber')).toBe(false);
      expect(isAllowedDownloadUrl('', 'telegram')).toBe(false);
    });
  });

  describe('SSRF protection — integration with downloadMedia', () => {
    it('returns null for disallowed Viber URL', async () => {
      const mediaInfo: MediaInfo = { type: 'picture', url: 'http://evil.com/ssrf' };
      const result = await downloadMedia('viber', mediaInfo, {});
      expect(result).toBeNull();
      expect(mockAxios.get).not.toHaveBeenCalled();
    });

    it('returns null for disallowed Telegram URL', async () => {
      mockTelegramService.getFileUrl.mockResolvedValue('http://internal:8080/secret');
      const mediaInfo: MediaInfo = { type: 'photo', url: null, fileId: 'tg-123' };
      const result = await downloadMedia('telegram', mediaInfo, { telegram_bot_token: 'TOKEN' });
      expect(result).toBeNull();
      expect(mockAxios.get).not.toHaveBeenCalled();
    });

    it('returns null for disallowed WhatsApp URL', async () => {
      mockWhatsappService.getMediaUrl.mockResolvedValue('http://169.254.169.254/metadata');
      const mediaInfo: MediaInfo = { type: 'image', url: null, mediaId: 'wa-789' };
      const result = await downloadMedia('whatsapp', mediaInfo, { whatsapp_access_token: 'WA_TOKEN' });
      expect(result).toBeNull();
      expect(mockAxios.get).not.toHaveBeenCalled();
    });
  });

  describe('file naming', () => {
    it('uses provided fileName', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = { type: 'picture', url: 'https://dl.viber.com/img', fileName: 'vacation.jpg' };
      const result = await downloadMedia('viber', mediaInfo, {});

      expect(result!.fileName).toBe('vacation.jpg');
    });

    it('generates fileName from mimeType when not provided', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = { type: 'picture', url: 'https://dl.viber.com/img', mimeType: 'image/png' };
      const result = await downloadMedia('viber', mediaInfo, {});

      expect(result!.fileName).toMatch(/^media_\d+\.png$/);
    });

    it('generates fileName from type when no mimeType', async () => {
      mockAxios.get.mockResolvedValue({ data: jpegBuffer });

      const mediaInfo: MediaInfo = { type: 'video', url: 'https://dl.viber.com/vid' };
      const result = await downloadMedia('viber', mediaInfo, {});

      expect(result!.fileName).toMatch(/^media_\d+\.mp4$/);
    });
  });
});
