import {
  isWhatsAppTextMessage,
  getWhatsAppTextContent,
  getWhatsAppSenderPhone,
  getWhatsAppSenderName,
  getWhatsAppMessageId,
  getWhatsAppPhoneNumberId,
  isWhatsAppMediaMessage,
  getWhatsAppMediaInfo,
  WhatsAppWebhookPayload,
} from '../whatsapp-helpers';

function makePayload(overrides: Partial<WhatsAppWebhookPayload> = {}): WhatsAppWebhookPayload {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'entry-1',
      changes: [{
        value: {
          messaging_product: 'whatsapp',
          metadata: {
            display_phone_number: '15551234567',
            phone_number_id: '123456789',
          },
          contacts: [{ profile: { name: 'John Doe' }, wa_id: '381601234567' }],
          messages: [{
            from: '381601234567',
            id: 'wamid.abc123',
            timestamp: '1234567890',
            type: 'text',
            text: { body: 'Hello' },
          }],
        },
        field: 'messages',
      }],
    }],
    ...overrides,
  };
}

function makeStatusPayload(): WhatsAppWebhookPayload {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'entry-1',
      changes: [{
        value: {
          messaging_product: 'whatsapp',
          metadata: {
            display_phone_number: '15551234567',
            phone_number_id: '123456789',
          },
          statuses: [{ id: 'wamid.abc123', status: 'delivered' }],
        },
        field: 'messages',
      }],
    }],
  };
}

describe('whatsapp-helpers', () => {
  describe('isWhatsAppTextMessage', () => {
    it('returns true for text message', () => {
      expect(isWhatsAppTextMessage(makePayload())).toBe(true);
    });

    it('returns false for image message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'image';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      expect(isWhatsAppTextMessage(payload)).toBe(false);
    });

    it('returns false for status updates (no messages)', () => {
      expect(isWhatsAppTextMessage(makeStatusPayload())).toBe(false);
    });

    it('returns false for empty entry', () => {
      expect(isWhatsAppTextMessage({ object: 'whatsapp_business_account', entry: [] })).toBe(false);
    });

    it('returns false for missing text body', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      expect(isWhatsAppTextMessage(payload)).toBe(false);
    });
  });

  describe('getWhatsAppTextContent', () => {
    it('returns text body', () => {
      expect(getWhatsAppTextContent(makePayload())).toBe('Hello');
    });

    it('returns null for non-text message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'image';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      expect(getWhatsAppTextContent(payload)).toBeNull();
    });

    it('returns null for status update', () => {
      expect(getWhatsAppTextContent(makeStatusPayload())).toBeNull();
    });
  });

  describe('getWhatsAppSenderPhone', () => {
    it('returns sender phone number', () => {
      expect(getWhatsAppSenderPhone(makePayload())).toBe('381601234567');
    });

    it('returns null when no messages', () => {
      expect(getWhatsAppSenderPhone(makeStatusPayload())).toBeNull();
    });
  });

  describe('getWhatsAppSenderName', () => {
    it('returns contact profile name', () => {
      expect(getWhatsAppSenderName(makePayload())).toBe('John Doe');
    });

    it('returns Unknown when no contacts', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.contacts = undefined;
      expect(getWhatsAppSenderName(payload)).toBe('Unknown');
    });
  });

  describe('getWhatsAppMessageId', () => {
    it('returns message id', () => {
      expect(getWhatsAppMessageId(makePayload())).toBe('wamid.abc123');
    });

    it('returns null when no messages', () => {
      expect(getWhatsAppMessageId(makeStatusPayload())).toBeNull();
    });
  });

  describe('getWhatsAppPhoneNumberId', () => {
    it('returns phone_number_id from metadata', () => {
      expect(getWhatsAppPhoneNumberId(makePayload())).toBe('123456789');
    });

    it('returns null for empty entry', () => {
      expect(getWhatsAppPhoneNumberId({ object: 'whatsapp_business_account', entry: [] })).toBeNull();
    });
  });

  describe('isWhatsAppMediaMessage', () => {
    it('returns true for image message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'image';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      (payload.entry[0].changes[0].value.messages![0] as any).image = { id: 'media-1', mime_type: 'image/jpeg' };
      expect(isWhatsAppMediaMessage(payload)).toBe(true);
    });

    it('returns true for document message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'document';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      (payload.entry[0].changes[0].value.messages![0] as any).document = { id: 'media-2', filename: 'doc.pdf' };
      expect(isWhatsAppMediaMessage(payload)).toBe(true);
    });

    it('returns true for video message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'video';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      expect(isWhatsAppMediaMessage(payload)).toBe(true);
    });

    it('returns true for audio message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'audio';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      expect(isWhatsAppMediaMessage(payload)).toBe(true);
    });

    it('returns false for text message', () => {
      expect(isWhatsAppMediaMessage(makePayload())).toBe(false);
    });

    it('returns false for status updates', () => {
      expect(isWhatsAppMediaMessage(makeStatusPayload())).toBe(false);
    });
  });

  describe('getWhatsAppMediaInfo', () => {
    it('returns media info for image message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'image';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      (payload.entry[0].changes[0].value.messages![0] as any).image = { id: 'media-1', mime_type: 'image/jpeg' };
      const info = getWhatsAppMediaInfo(payload);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('image');
      expect(info!.mediaId).toBe('media-1');
      expect(info!.mimeType).toBe('image/jpeg');
    });

    it('returns media info for document message', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'document';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      (payload.entry[0].changes[0].value.messages![0] as any).document = { id: 'media-2', filename: 'report.pdf', mime_type: 'application/pdf' };
      const info = getWhatsAppMediaInfo(payload);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('document');
      expect(info!.mediaId).toBe('media-2');
      expect(info!.fileName).toBe('report.pdf');
    });

    it('returns null for text message', () => {
      expect(getWhatsAppMediaInfo(makePayload())).toBeNull();
    });

    it('returns null for status updates', () => {
      expect(getWhatsAppMediaInfo(makeStatusPayload())).toBeNull();
    });

    it('returns video info', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'video';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      (payload.entry[0].changes[0].value.messages![0] as any).video = { id: 'media-vid', mime_type: 'video/mp4' };
      const info = getWhatsAppMediaInfo(payload);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('video');
      expect(info!.mediaId).toBe('media-vid');
    });

    it('returns audio info', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'audio';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      (payload.entry[0].changes[0].value.messages![0] as any).audio = { id: 'media-audio', mime_type: 'audio/ogg' };
      const info = getWhatsAppMediaInfo(payload);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('audio');
      expect(info!.mediaId).toBe('media-audio');
    });

    it('handles missing media content object gracefully', () => {
      const payload = makePayload();
      payload.entry[0].changes[0].value.messages![0].type = 'image';
      payload.entry[0].changes[0].value.messages![0].text = undefined;
      // No image property set at all
      const info = getWhatsAppMediaInfo(payload);
      expect(info).not.toBeNull();
      expect(info!.type).toBe('image');
      expect(info!.mediaId).toBeUndefined();
    });
  });
});
