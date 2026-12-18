import axios from 'axios';
import FormData from 'form-data';
import { logger } from '../../config/logger';
import { env } from '../../config/env';
import {
  ChatwootSendMessageOptions,
  ChatwootCreateConversationOptions,
  ChatwootSendAttachmentOptions,
} from './chatwoot.types';

const CHATWOOT_BASE_URL = env.CHATWOOT_BASE_URL;

export const chatwootService = {
  async findOrCreateConversation(options: ChatwootCreateConversationOptions): Promise<number | null> {
    try {
      // First, find or create a contact
      const contactId = await findOrCreateContact(options);
      if (!contactId) return null;

      // Search for existing open conversation for this contact in this inbox
      const existingId = await findOpenConversation(options, contactId);
      if (existingId) {
        logger.info({ conversationId: existingId, contactId }, 'Reusing existing Chatwoot conversation');
        return existingId;
      }

      // Create new conversation only if none exists
      const response = await axios.post(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations`,
        {
          inbox_id: options.inboxId,
          contact_id: contactId,
          status: 'open',
        },
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
            'Content-Type': 'application/json',
          },
        }
      );

      const conversationId = response.data.id;
      logger.info({ conversationId, contactId }, 'Chatwoot conversation created');
      return conversationId;
    } catch (err) {
      logger.error({ err }, 'Failed to find or create Chatwoot conversation');
      return null;
    }
  },

  /** @deprecated Use findOrCreateConversation instead */
  async createConversation(options: ChatwootCreateConversationOptions): Promise<number | null> {
    return this.findOrCreateConversation(options);
  },

  /**
   * Send a text message to a Chatwoot conversation.
   * **Swallows errors** — logs and continues; callers do not need try/catch.
   */
  async sendMessage(options: ChatwootSendMessageOptions): Promise<void> {
    try {
      await axios.post(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations/${options.conversationId}/messages`,
        {
          content: options.content,
          message_type: options.messageType,
        },
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
            'Content-Type': 'application/json',
          },
        }
      );
    } catch (err) {
      logger.error({ err, conversationId: options.conversationId }, 'Failed to send Chatwoot message');
    }
  },

  /**
   * Add a private internal note to a Chatwoot conversation.
   * **Swallows errors** — logs and continues; callers do not need try/catch.
   */
  async addInternalNote(options: {
    chatwootApiToken: string;
    chatwootAccountId: number;
    conversationId: number;
    content: string;
  }): Promise<void> {
    try {
      await axios.post(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations/${options.conversationId}/messages`,
        {
          content: options.content,
          message_type: 'outgoing',
          private: true,
        },
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
            'Content-Type': 'application/json',
          },
        }
      );
    } catch (err) {
      logger.error({ err, conversationId: options.conversationId }, 'Failed to add Chatwoot internal note');
    }
  },

  async reopenConversation(options: {
    chatwootApiToken: string;
    chatwootAccountId: number;
    conversationId: number;
  }): Promise<boolean> {
    try {
      await axios.post(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations/${options.conversationId}/toggle_status`,
        { status: 'open' },
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
            'Content-Type': 'application/json',
          },
        }
      );
      return true;
    } catch (err) {
      logger.error({ err, conversationId: options.conversationId }, 'Failed to reopen Chatwoot conversation');
      return false;
    }
  },

  /**
   * Assign a Chatwoot conversation to an agent.
   * **Swallows errors** — logs and continues; callers do not need try/catch.
   */
  async assignConversation(options: {
    chatwootApiToken: string;
    chatwootAccountId: number;
    conversationId: number;
    assigneeId?: number;
  }): Promise<void> {
    try {
      await axios.post(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations/${options.conversationId}/assignments`,
        {
          assignee_id: options.assigneeId || null,
        },
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
            'Content-Type': 'application/json',
          },
        }
      );
    } catch (err) {
      logger.error({ err, conversationId: options.conversationId }, 'Failed to assign Chatwoot conversation');
    }
  },

  /**
   * Upload a file attachment to a Chatwoot conversation.
   * **Throws on error** — callers must catch and handle the fallback (e.g. send text description).
   */
  async sendMessageWithAttachment(options: ChatwootSendAttachmentOptions): Promise<number | null> {
    try {
      const form = new FormData();
      form.append('attachments[]', options.attachment.buffer, {
        filename: options.attachment.fileName,
        contentType: options.attachment.mimeType,
      });
      if (options.content) {
        form.append('content', options.content);
      }
      form.append('message_type', options.messageType);

      const response = await axios.post(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations/${options.conversationId}/messages`,
        form,
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
            ...form.getHeaders(),
          },
          maxContentLength: 25 * 1024 * 1024,
          maxBodyLength: 25 * 1024 * 1024,
        }
      );

      return response.data?.id || null;
    } catch (err) {
      logger.error({ err, conversationId: options.conversationId }, 'Failed to send Chatwoot attachment');
      throw err;
    }
  },

  /**
   * Delete a message from a Chatwoot conversation.
   * **Swallows errors** — safe for fire-and-forget usage (cleanup, best-effort deletion).
   */
  async deleteMessage(options: {
    chatwootApiToken: string;
    chatwootAccountId: number;
    conversationId: number;
    messageId: number;
  }): Promise<void> {
    try {
      await axios.delete(
        `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/conversations/${options.conversationId}/messages/${options.messageId}`,
        {
          headers: {
            'api_access_token': options.chatwootApiToken,
          },
        }
      );
    } catch (err) {
      logger.error({ err, messageId: options.messageId }, 'Failed to delete Chatwoot message');
    }
  },
};

async function findOpenConversation(
  options: ChatwootCreateConversationOptions,
  contactId: number
): Promise<number | null> {
  try {
    const response = await axios.get(
      `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/contacts/${contactId}/conversations`,
      {
        headers: { 'api_access_token': options.chatwootApiToken },
      }
    );

    const conversations = response.data?.payload || [];
    const open = conversations.find(
      (c: any) => c.inbox_id === options.inboxId && (c.status === 'open' || c.status === 'pending')
    );

    return open?.id || null;
  } catch (err) {
    logger.error({ err, contactId }, 'Failed to search existing Chatwoot conversations');
    return null;
  }
}

async function findOrCreateContact(
  options: ChatwootCreateConversationOptions
): Promise<number | null> {
  try {
    // Search for existing contact by identifier
    const searchResponse = await axios.get(
      `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/contacts/search`,
      {
        params: { q: options.identifier },
        headers: { 'api_access_token': options.chatwootApiToken },
      }
    );

    const existing = searchResponse.data.payload?.find(
      (c: any) => c.identifier === options.identifier
    );
    if (existing) return existing.id;

    // Create new contact
    const createResponse = await axios.post(
      `${CHATWOOT_BASE_URL}/api/v1/accounts/${options.chatwootAccountId}/contacts`,
      {
        name: options.contactName,
        identifier: options.identifier,
      },
      {
        headers: {
          'api_access_token': options.chatwootApiToken,
          'Content-Type': 'application/json',
        },
      }
    );

    return createResponse.data.payload?.contact?.id || null;
  } catch (err) {
    logger.error({ err }, 'Failed to find or create Chatwoot contact');
    return null;
  }
}
