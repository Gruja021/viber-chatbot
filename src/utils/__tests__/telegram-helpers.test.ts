import {
  isTelegramTextMessage,
  getTelegramTextContent,
  getTelegramSenderName,
  isTelegramMediaMessage,
  getTelegramMediaInfo,
  TelegramUpdate,
  TelegramMessage,
} from '../telegram-helpers';

function makeUpdate(overrides: Partial<TelegramUpdate> = {}): TelegramUpdate {
  return { update_id: 1, ...overrides };
}

function makeMessage(overrides: Partial<TelegramMessage> = {}): TelegramMessage {
  return {
    message_id: 100,
    chat: { id: 123, type: 'private' },
    date: Math.floor(Date.now() / 1000),
    ...overrides,
  };
}

describe('telegram-helpers', () => {
  describe('isTelegramTextMessage', () => {
    it('returns true when message has text and from', () => {
      const update = makeUpdate({
        message: makeMessage({
          text: 'Hello',
          from: { id: 1, is_bot: false, first_name: 'User' },
        }),
      });
      expect(isTelegramTextMessage(update)).toBe(true);
    });

    it('returns false when message has no text', () => {
      const update = makeUpdate({
        message: makeMessage({
          from: { id: 1, is_bot: false, first_name: 'User' },
        }),
      });
      expect(isTelegramTextMessage(update)).toBe(false);
    });

    it('returns false when message has no from', () => {
      const update = makeUpdate({
        message: makeMessage({ text: 'Hello' }),
      });
      expect(isTelegramTextMessage(update)).toBe(false);
    });

    it('returns false when no message', () => {
      expect(isTelegramTextMessage(makeUpdate())).toBe(false);
    });
  });

  describe('getTelegramTextContent', () => {
    it('returns text when present', () => {
      const update = makeUpdate({
        message: makeMessage({ text: 'Hello world' }),
      });
      expect(getTelegramTextContent(update)).toBe('Hello world');
    });

    it('returns null when no text', () => {
      const update = makeUpdate({
        message: makeMessage(),
      });
      expect(getTelegramTextContent(update)).toBeNull();
    });

    it('returns null when no message', () => {
      expect(getTelegramTextContent(makeUpdate())).toBeNull();
    });
  });

  describe('getTelegramSenderName', () => {
    it('returns first_name when no last_name', () => {
      const msg = makeMessage({
        from: { id: 1, is_bot: false, first_name: 'John' },
      });
      expect(getTelegramSenderName(msg)).toBe('John');
    });

    it('returns full name when last_name present', () => {
      const msg = makeMessage({
        from: { id: 1, is_bot: false, first_name: 'John', last_name: 'Doe' },
      });
      expect(getTelegramSenderName(msg)).toBe('John Doe');
    });

    it('returns Unknown when no from', () => {
      const msg = makeMessage();
      expect(getTelegramSenderName(msg)).toBe('Unknown');
    });
  });

  describe('isTelegramMediaMessage', () => {
    it('returns true for photo message', () => {
      const update = makeUpdate({
        message: makeMessage({
          photo: [{ file_id: 'abc', file_unique_id: 'u1', width: 100, height: 100 }],
        } as any),
      });
      expect(isTelegramMediaMessage(update)).toBe(true);
    });

    it('returns true for document message', () => {
      const update = makeUpdate({
        message: makeMessage({
          document: { file_id: 'abc', file_unique_id: 'u1' },
        } as any),
      });
      expect(isTelegramMediaMessage(update)).toBe(true);
    });

    it('returns true for video message', () => {
      const update = makeUpdate({
        message: makeMessage({
          video: { file_id: 'abc', file_unique_id: 'u1', width: 320, height: 240, duration: 10 },
        } as any),
      });
      expect(isTelegramMediaMessage(update)).toBe(true);
    });

    it('returns true for audio message', () => {
      const update = makeUpdate({
        message: makeMessage({
          audio: { file_id: 'abc', file_unique_id: 'u1', duration: 30 },
        } as any),
      });
      expect(isTelegramMediaMessage(update)).toBe(true);
    });

    it('returns true for voice message', () => {
      const update = makeUpdate({
        message: makeMessage({
          voice: { file_id: 'abc', file_unique_id: 'u1', duration: 5 },
        } as any),
      });
      expect(isTelegramMediaMessage(update)).toBe(true);
    });

    it('returns false for text-only message', () => {
      const update = makeUpdate({
        message: makeMessage({ text: 'Hello' }),
      });
      expect(isTelegramMediaMessage(update)).toBe(false);
    });

    it('returns false when no message', () => {
      expect(isTelegramMediaMessage(makeUpdate())).toBe(false);
    });
  });

  describe('getTelegramMediaInfo', () => {
    it('returns photo info (largest size)', () => {
      const update = makeUpdate({
        message: makeMessage({
          photo: [
            { file_id: 'small', file_unique_id: 'u1', width: 100, height: 100, file_size: 500 },
            { file_id: 'large', file_unique_id: 'u2', width: 800, height: 600, file_size: 5000 },
          ],
        } as any),
      });
      const info = getTelegramMediaInfo(update);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('photo');
      expect(info!.fileId).toBe('large');
      expect(info!.fileSize).toBe(5000);
    });

    it('returns document info', () => {
      const update = makeUpdate({
        message: makeMessage({
          document: { file_id: 'doc1', file_unique_id: 'u1', file_name: 'report.pdf', mime_type: 'application/pdf', file_size: 10240 },
        } as any),
      });
      const info = getTelegramMediaInfo(update);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('document');
      expect(info!.fileId).toBe('doc1');
      expect(info!.fileName).toBe('report.pdf');
      expect(info!.mimeType).toBe('application/pdf');
    });

    it('returns null for text-only message', () => {
      const update = makeUpdate({
        message: makeMessage({ text: 'Hello' }),
      });
      expect(getTelegramMediaInfo(update)).toBeNull();
    });

    it('returns null when no message', () => {
      expect(getTelegramMediaInfo(makeUpdate())).toBeNull();
    });

    it('returns voice info', () => {
      const update = makeUpdate({
        message: makeMessage({
          voice: { file_id: 'voice-1', file_unique_id: 'u1', duration: 5, mime_type: 'audio/ogg' },
        } as any),
      });
      const info = getTelegramMediaInfo(update);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('voice');
      expect(info!.fileId).toBe('voice-1');
      expect(info!.mimeType).toBe('audio/ogg');
    });

    it('returns video info', () => {
      const update = makeUpdate({
        message: makeMessage({
          video: { file_id: 'vid-1', file_unique_id: 'u1', width: 1920, height: 1080, duration: 30, file_size: 50000 },
        } as any),
      });
      const info = getTelegramMediaInfo(update);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('video');
      expect(info!.fileId).toBe('vid-1');
      expect(info!.fileSize).toBe(50000);
    });

    it('returns audio info', () => {
      const update = makeUpdate({
        message: makeMessage({
          audio: { file_id: 'audio-1', file_unique_id: 'u1', duration: 180, file_name: 'song.mp3', mime_type: 'audio/mpeg' },
        } as any),
      });
      const info = getTelegramMediaInfo(update);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('audio');
      expect(info!.fileName).toBe('song.mp3');
    });
  });
});
