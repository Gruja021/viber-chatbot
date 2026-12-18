import sharp from 'sharp';
import { logger } from '../../config/logger';
import { DownloadedMedia } from './media-downloader';

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 80;

const RESIZABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export async function compressImage(media: DownloadedMedia): Promise<DownloadedMedia> {
  if (!RESIZABLE_TYPES.includes(media.mimeType)) {
    return media;
  }

  try {
    const metadata = await sharp(media.buffer).metadata();

    // Skip if already small enough (both dimensions <= MAX_DIMENSION)
    if (metadata.width && metadata.width <= MAX_DIMENSION &&
        metadata.height && metadata.height <= MAX_DIMENSION) {
      return media;
    }

    const resized = await sharp(media.buffer)
      .resize(MAX_DIMENSION, MAX_DIMENSION, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();

    // Only use resized if actually smaller
    if (resized.length >= media.fileSize) {
      return media;
    }

    const baseName = media.fileName.replace(/\.\w+$/, '');
    const jpgFileName = `${baseName}.jpg`;

    logger.debug(
      { original: media.fileSize, compressed: resized.length, ratio: (resized.length / media.fileSize * 100).toFixed(0) + '%' },
      'Image compressed before Chatwoot upload'
    );

    return {
      buffer: resized,
      mimeType: 'image/jpeg',
      fileName: jpgFileName,
      fileSize: resized.length,
    };
  } catch (err) {
    logger.warn({ err, fileName: media.fileName }, 'Image compression failed, using original');
    return media;
  }
}
