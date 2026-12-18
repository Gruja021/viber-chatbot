import { compressImage } from '../image-processor';
import { DownloadedMedia } from '../media-downloader';

// Mock sharp module — fluent chain: every method returns the instance
const mockToBuffer = jest.fn();
const mockMetadata = jest.fn();
const mockSharpInstance: any = {
  metadata: mockMetadata,
};
mockSharpInstance.resize = jest.fn().mockReturnValue(mockSharpInstance);
mockSharpInstance.flatten = jest.fn().mockReturnValue(mockSharpInstance);
mockSharpInstance.jpeg = jest.fn().mockReturnValue(mockSharpInstance);
mockSharpInstance.toBuffer = mockToBuffer;

const mockSharp = jest.fn().mockReturnValue(mockSharpInstance);

jest.mock('sharp', () => ({
  __esModule: true,
  default: (...args: any[]) => mockSharp(...args),
}));

const makeMedia = (overrides: Partial<DownloadedMedia> = {}): DownloadedMedia => ({
  buffer: Buffer.alloc(500000), // 500 KB
  mimeType: 'image/jpeg',
  fileName: 'photo.jpg',
  fileSize: 500000,
  ...overrides,
});

describe('image-processor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: large image that gets compressed
    mockMetadata.mockResolvedValue({ width: 3000, height: 2000 });
    mockToBuffer.mockResolvedValue(Buffer.alloc(100000)); // 100 KB compressed
  });

  it('compresses JPEG images larger than 1280px', async () => {
    const media = makeMedia();
    const result = await compressImage(media);

    // Two sharp() calls: one for metadata, one for resize
    expect(mockSharp).toHaveBeenCalledTimes(2);
    expect(mockSharp).toHaveBeenCalledWith(media.buffer);
    expect(mockSharpInstance.resize).toHaveBeenCalledWith(1280, 1280, {
      fit: 'inside',
      withoutEnlargement: true,
    });
    expect(mockSharpInstance.flatten).toHaveBeenCalledWith({ background: { r: 255, g: 255, b: 255 } });
    expect(mockSharpInstance.jpeg).toHaveBeenCalledWith({ quality: 80, mozjpeg: true });
    expect(result.fileSize).toBe(100000);
    expect(result.mimeType).toBe('image/jpeg');
  });

  it('compresses PNG images and converts to JPEG', async () => {
    const media = makeMedia({ mimeType: 'image/png', fileName: 'screenshot.png' });
    const result = await compressImage(media);

    expect(mockSharp).toHaveBeenCalled();
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.fileName).toBe('screenshot.jpg');
  });

  it('compresses WebP images and converts to JPEG', async () => {
    const media = makeMedia({ mimeType: 'image/webp', fileName: 'image.webp' });
    const result = await compressImage(media);

    expect(mockSharp).toHaveBeenCalled();
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.fileName).toBe('image.jpg');
  });

  it('skips non-image types (PDF)', async () => {
    const media = makeMedia({ mimeType: 'application/pdf', fileName: 'doc.pdf' });
    const result = await compressImage(media);

    expect(mockSharp).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('skips non-image types (video)', async () => {
    const media = makeMedia({ mimeType: 'video/mp4', fileName: 'video.mp4' });
    const result = await compressImage(media);

    expect(mockSharp).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('skips non-image types (audio)', async () => {
    const media = makeMedia({ mimeType: 'audio/mpeg', fileName: 'audio.mp3' });
    const result = await compressImage(media);

    expect(mockSharp).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('skips GIF to preserve animation', async () => {
    const media = makeMedia({ mimeType: 'image/gif', fileName: 'animated.gif' });
    const result = await compressImage(media);

    expect(mockSharp).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('skips SVG images', async () => {
    const media = makeMedia({ mimeType: 'image/svg+xml', fileName: 'logo.svg' });
    const result = await compressImage(media);

    expect(mockSharp).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('skips images already within 1280px', async () => {
    mockMetadata.mockResolvedValue({ width: 1024, height: 768 });
    const media = makeMedia();
    const result = await compressImage(media);

    expect(mockSharpInstance.resize).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('skips images at exactly 1280px', async () => {
    mockMetadata.mockResolvedValue({ width: 1280, height: 960 });
    const media = makeMedia();
    const result = await compressImage(media);

    expect(mockSharpInstance.resize).not.toHaveBeenCalled();
    expect(result).toBe(media);
  });

  it('proceeds with resize when metadata dimensions are undefined', async () => {
    mockMetadata.mockResolvedValue({ width: undefined, height: undefined });
    const media = makeMedia();
    const result = await compressImage(media);

    // Undefined dimensions → truthy check fails → falls through to resize
    expect(mockSharpInstance.resize).toHaveBeenCalled();
    expect(result.fileSize).toBe(100000);
  });

  it('uses original if compressed is not smaller', async () => {
    mockToBuffer.mockResolvedValue(Buffer.alloc(600000)); // bigger than original
    const media = makeMedia();
    const result = await compressImage(media);

    expect(result).toBe(media);
  });

  it('returns original on sharp error (graceful fallback)', async () => {
    mockMetadata.mockRejectedValue(new Error('Corrupt image'));
    const media = makeMedia();
    const result = await compressImage(media);

    expect(result).toBe(media);
  });

  it('changes fileName extension to .jpg', async () => {
    const media = makeMedia({ mimeType: 'image/png', fileName: 'screenshot.png' });
    const result = await compressImage(media);

    expect(result.fileName).toBe('screenshot.jpg');
  });

  it('appends .jpg when fileName has no extension', async () => {
    const media = makeMedia({ fileName: 'photo' });
    const result = await compressImage(media);

    expect(result.fileName).toBe('photo.jpg');
    expect(result.mimeType).toBe('image/jpeg');
  });

  it('processes width-only oversized images', async () => {
    mockMetadata.mockResolvedValue({ width: 2000, height: 800 });
    const media = makeMedia();
    const result = await compressImage(media);

    expect(mockSharpInstance.resize).toHaveBeenCalledWith(1280, 1280, {
      fit: 'inside',
      withoutEnlargement: true,
    });
    expect(result.fileSize).toBe(100000);
  });

  it('processes height-only oversized images', async () => {
    mockMetadata.mockResolvedValue({ width: 1000, height: 2000 });
    const media = makeMedia();
    const result = await compressImage(media);

    expect(mockSharpInstance.resize).toHaveBeenCalledWith(1280, 1280, {
      fit: 'inside',
      withoutEnlargement: true,
    });
    expect(result.fileSize).toBe(100000);
  });
});
