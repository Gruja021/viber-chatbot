import {
  isMessageEvent,
  isConversationStarted,
  isSubscribed,
  isUnsubscribed,
  isWebhookEvent,
  getTextContent,
  getViberMediaInfo,
  ViberWebhookEvent,
} from '../viber-helpers';

function makeEvent(event: string, extra: Partial<ViberWebhookEvent> = {}): ViberWebhookEvent {
  return { event, timestamp: Date.now(), ...extra };
}

describe('viber-helpers', () => {
  describe('isMessageEvent', () => {
    it('returns true for message event', () => {
      expect(isMessageEvent(makeEvent('message'))).toBe(true);
    });
    it('returns false for other events', () => {
      expect(isMessageEvent(makeEvent('webhook'))).toBe(false);
      expect(isMessageEvent(makeEvent('subscribed'))).toBe(false);
      expect(isMessageEvent(makeEvent('conversation_started'))).toBe(false);
    });
  });

  describe('isConversationStarted', () => {
    it('returns true for conversation_started', () => {
      expect(isConversationStarted(makeEvent('conversation_started'))).toBe(true);
    });
    it('returns false for other events', () => {
      expect(isConversationStarted(makeEvent('message'))).toBe(false);
      expect(isConversationStarted(makeEvent('webhook'))).toBe(false);
    });
  });

  describe('isSubscribed', () => {
    it('returns true for subscribed', () => {
      expect(isSubscribed(makeEvent('subscribed'))).toBe(true);
    });
    it('returns false for other events', () => {
      expect(isSubscribed(makeEvent('unsubscribed'))).toBe(false);
      expect(isSubscribed(makeEvent('message'))).toBe(false);
    });
  });

  describe('isUnsubscribed', () => {
    it('returns true for unsubscribed', () => {
      expect(isUnsubscribed(makeEvent('unsubscribed'))).toBe(true);
    });
    it('returns false for other events', () => {
      expect(isUnsubscribed(makeEvent('subscribed'))).toBe(false);
      expect(isUnsubscribed(makeEvent('message'))).toBe(false);
    });
  });

  describe('isWebhookEvent', () => {
    it('returns true for webhook event', () => {
      expect(isWebhookEvent(makeEvent('webhook'))).toBe(true);
    });
    it('returns false for other events', () => {
      expect(isWebhookEvent(makeEvent('message'))).toBe(false);
      expect(isWebhookEvent(makeEvent('conversation_started'))).toBe(false);
    });
  });

  describe('getTextContent', () => {
    it('returns text for text message', () => {
      const event = makeEvent('message', {
        message: { type: 'text', text: 'Hello!' },
      });
      expect(getTextContent(event)).toBe('Hello!');
    });

    it('returns null for non-text message type', () => {
      const event = makeEvent('message', {
        message: { type: 'picture', media: 'http://example.com/img.jpg' },
      });
      expect(getTextContent(event)).toBeNull();
    });

    it('returns null when text is missing on text type', () => {
      const event = makeEvent('message', {
        message: { type: 'text' },
      });
      expect(getTextContent(event)).toBeNull();
    });

    it('returns null when message is missing', () => {
      const event = makeEvent('message');
      expect(getTextContent(event)).toBeNull();
    });
  });

  describe('getViberMediaInfo', () => {
    it('returns media info for picture message', () => {
      const event = makeEvent('message', {
        message: { type: 'picture', media: 'http://example.com/img.jpg' },
      });
      const info = getViberMediaInfo(event);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('picture');
      expect(info!.url).toBe('http://example.com/img.jpg');
    });

    it('returns media info for file message', () => {
      const event = makeEvent('message', {
        message: { type: 'file', media: 'http://example.com/doc.pdf', file_name: 'doc.pdf', file_size: 2048 },
      });
      const info = getViberMediaInfo(event);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('file');
      expect(info!.fileName).toBe('doc.pdf');
      expect(info!.fileSize).toBe(2048);
    });

    it('returns media info for video message', () => {
      const event = makeEvent('message', {
        message: { type: 'video', media: 'http://example.com/vid.mp4' },
      });
      const info = getViberMediaInfo(event);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('video');
    });

    it('returns media info for audio message', () => {
      const event = makeEvent('message', {
        message: { type: 'audio', media: 'http://example.com/audio.mp3' },
      });
      const info = getViberMediaInfo(event);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('audio');
    });

    it('returns null for text message', () => {
      const event = makeEvent('message', {
        message: { type: 'text', text: 'Hello' },
      });
      expect(getViberMediaInfo(event)).toBeNull();
    });

    it('returns null when no message', () => {
      const event = makeEvent('message');
      expect(getViberMediaInfo(event)).toBeNull();
    });

    it('returns null url when media property is undefined', () => {
      const event = makeEvent('message', {
        message: { type: 'picture' },
      });
      const info = getViberMediaInfo(event);
      expect(info).not.toBeNull();
      expect(info!.url).toBeNull();
    });

    it('returns null for sticker type (not in media types)', () => {
      const event = makeEvent('message', {
        message: { type: 'sticker', media: 'http://example.com/sticker.png' },
      });
      expect(getViberMediaInfo(event)).toBeNull();
    });
  });
});
