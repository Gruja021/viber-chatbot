export interface WhatsAppContact {
  profile: { name: string };
  wa_id: string;
}

export interface WhatsAppTextMessage {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body: string };
}

export interface WhatsAppMetadata {
  display_phone_number: string;
  phone_number_id: string;
}

export interface WhatsAppValue {
  messaging_product: string;
  metadata: WhatsAppMetadata;
  contacts?: WhatsAppContact[];
  messages?: WhatsAppTextMessage[];
  statuses?: unknown[];
}

export interface WhatsAppChange {
  value: WhatsAppValue;
  field: string;
}

export interface WhatsAppEntry {
  id: string;
  changes: WhatsAppChange[];
}

export interface WhatsAppWebhookPayload {
  object: string;
  entry: WhatsAppEntry[];
}

export function isWhatsAppTextMessage(payload: WhatsAppWebhookPayload): boolean {
  const entry = payload.entry?.[0];
  const change = entry?.changes?.[0];
  const message = change?.value?.messages?.[0];
  return !!message && message.type === 'text' && !!message.text?.body;
}

export function getWhatsAppTextContent(payload: WhatsAppWebhookPayload): string | null {
  const message = payload.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (message?.type === 'text' && message.text?.body) {
    return message.text.body;
  }
  return null;
}

export function getWhatsAppSenderPhone(payload: WhatsAppWebhookPayload): string | null {
  const message = payload.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  return message?.from || null;
}

export function getWhatsAppSenderName(payload: WhatsAppWebhookPayload): string {
  const contact = payload.entry?.[0]?.changes?.[0]?.value?.contacts?.[0];
  return contact?.profile?.name || 'Unknown';
}

export function getWhatsAppMessageId(payload: WhatsAppWebhookPayload): string | null {
  const message = payload.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  return message?.id || null;
}

export function getWhatsAppPhoneNumberId(payload: WhatsAppWebhookPayload): string | null {
  const metadata = payload.entry?.[0]?.changes?.[0]?.value?.metadata;
  return metadata?.phone_number_id || null;
}
