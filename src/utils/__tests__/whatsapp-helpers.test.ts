import {
  isWhatsAppTextMessage,
  getWhatsAppTextContent,
  getWhatsAppSenderPhone,
  getWhatsAppSenderName,
  getWhatsAppMessageId,
  getWhatsAppPhoneNumberId,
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
});
