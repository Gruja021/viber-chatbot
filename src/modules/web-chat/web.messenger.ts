import { PlatformMessenger } from '../../types/platform';
import { webChatService } from './web-chat.service';

export const webMessenger: PlatformMessenger = {
  async sendTextMessage(tenant: any, receiverId: string, text: string): Promise<void> {
    webChatService.sendMessage(tenant.id, receiverId, text, 'bot');
  },
};
