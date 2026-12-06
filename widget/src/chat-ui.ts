import { getStyles } from './styles';
import { ChatMessage, WidgetConfig } from './types';

const CHAT_ICON_SVG = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg>`;
const CLOSE_ICON_SVG = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>`;
const MINIMIZE_ICON_SVG = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M19 13H5v-2h14v2z"/></svg>`;
const SEND_ICON_SVG = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>`;
const ATTACH_ICON_SVG = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-1.38 1.12-2.5 2.5-2.5s2.5 1.12 2.5 2.5v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z"/></svg>`;

export class ChatUI {
  private shadowRoot: ShadowRoot;
  private chatWindow: HTMLElement | null = null;
  private messagesContainer: HTMLElement | null = null;
  private typingIndicator: HTMLElement | null = null;
  private inputField: HTMLInputElement | null = null;
  private sendButton: HTMLButtonElement | null = null;
  private bubble: HTMLButtonElement | null = null;
  private isOpen = false;
  private config: WidgetConfig;
  private avatarInitials: string;
  private bodyOverflow = '';

  onSendMessage: ((text: string) => void) | null = null;

  constructor(host: HTMLElement, config: WidgetConfig) {
    this.config = config;
    this.avatarInitials = this.getInitials(config.firmName);
    this.shadowRoot = host.attachShadow({ mode: 'closed' });
    this.render();
    this.setupEvents();
  }

  private getInitials(name: string): string {
    return name
      .split(' ')
      .slice(0, 2)
      .map(w => w.charAt(0).toUpperCase())
      .join('');
  }

  private render(): void {
    // Inject styles
    const style = document.createElement('style');
    style.textContent = getStyles(this.config.widgetColor, this.config.bottomOffset);
    this.shadowRoot.appendChild(style);

    // Bubble
    this.bubble = document.createElement('button');
    this.bubble.className = 'tv-bubble';
    this.bubble.innerHTML = CHAT_ICON_SVG;
    this.bubble.setAttribute('aria-label', 'Open chat');
    this.shadowRoot.appendChild(this.bubble);

    // Chat window
    this.chatWindow = document.createElement('div');
    this.chatWindow.className = 'tv-chat-window';
    this.chatWindow.innerHTML = `
      <div class="tv-header">
        <div class="tv-header-info">
          <div class="tv-header-avatar">${this.avatarInitials}</div>
          <div class="tv-header-text">
            <h3>${this.escapeHtml(this.config.firmName)}</h3>
            <div class="tv-header-status">
              <span class="tv-status-dot"></span>
              <span class="tv-status-text">Online</span>
            </div>
          </div>
        </div>
        <div class="tv-header-actions">
          <button class="tv-header-btn tv-minimize-btn" aria-label="Minimize">${MINIMIZE_ICON_SVG}</button>
          <button class="tv-header-btn tv-close-btn" aria-label="Close">${CLOSE_ICON_SVG}</button>
        </div>
      </div>
      <div class="tv-messages"></div>
      <div class="tv-typing">
        <div class="tv-typing-dot"></div>
        <div class="tv-typing-dot"></div>
        <div class="tv-typing-dot"></div>
      </div>
      <div class="tv-input-area">
        <button class="tv-attach-btn" disabled title="Attachments coming soon">${ATTACH_ICON_SVG}</button>
        <input class="tv-input" type="text" placeholder="Napišite poruku..." maxlength="4000" />
        <button class="tv-send-btn" aria-label="Send">${SEND_ICON_SVG}</button>
      </div>
    `;
    this.shadowRoot.appendChild(this.chatWindow);

    // Cache refs
    this.messagesContainer = this.chatWindow.querySelector('.tv-messages');
    this.typingIndicator = this.chatWindow.querySelector('.tv-typing');
    this.inputField = this.chatWindow.querySelector('.tv-input');
    this.sendButton = this.chatWindow.querySelector('.tv-send-btn');
  }

  private setupEvents(): void {
    // Bubble click
    this.bubble?.addEventListener('click', () => this.toggle());

    // Close / minimize
    this.chatWindow?.querySelector('.tv-close-btn')?.addEventListener('click', () => this.close());
    this.chatWindow?.querySelector('.tv-minimize-btn')?.addEventListener('click', () => this.close());

    // Send button
    this.sendButton?.addEventListener('click', () => this.handleSend());

    // Enter key
    this.inputField?.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });

    // Mobile: swipe-down on header to close
    let touchStartY = 0;
    const header = this.chatWindow?.querySelector('.tv-header') as HTMLElement;
    header?.addEventListener('touchstart', (e: TouchEvent) => {
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    header?.addEventListener('touchend', (e: TouchEvent) => {
      const diff = e.changedTouches[0].clientY - touchStartY;
      if (diff > 50) this.close();
    }, { passive: true });

    // Handle visualViewport resize (mobile keyboard)
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        if (this.isOpen && this.chatWindow) {
          const vp = window.visualViewport!;
          if (window.innerWidth <= 480) {
            this.chatWindow.style.height = `${vp.height}px`;
          }
        }
      });
    }
  }

  private handleSend(): void {
    if (!this.inputField) return;
    const text = this.inputField.value.trim();
    if (!text) return;

    this.addMessage({
      text,
      message_type: 'text',
      sender: 'user',
      timestamp: new Date().toISOString(),
    });

    this.inputField.value = '';
    this.inputField.focus();

    if (this.onSendMessage) {
      this.onSendMessage(text);
    }
  }

  toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    this.isOpen = true;
    this.chatWindow?.classList.add('tv-open');
    this.bubble?.classList.add('tv-hidden');

    // On mobile, prevent body scroll
    if (window.innerWidth <= 480) {
      this.bodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    // Focus input after animation
    setTimeout(() => this.inputField?.focus(), 350);
  }

  close(): void {
    this.isOpen = false;
    this.chatWindow?.classList.remove('tv-open');
    this.bubble?.classList.remove('tv-hidden');

    // Restore body scroll
    if (window.innerWidth <= 480) {
      document.body.style.overflow = this.bodyOverflow;
    }
  }

  addMessage(msg: ChatMessage): void {
    if (!this.messagesContainer) return;

    const wrapper = document.createElement('div');
    wrapper.className = `tv-msg ${msg.sender}`;

    // Bot/agent messages get avatar
    if (msg.sender !== 'user') {
      const avatarHtml = `<div class="tv-msg-avatar"><span class="tv-msg-avatar-circle">${this.avatarInitials}</span></div>`;
      wrapper.innerHTML = avatarHtml;
    }

    const textEl = document.createElement('span');
    textEl.innerHTML = this.linkify(msg.text);
    wrapper.appendChild(textEl);

    // Timestamp
    const timeEl = document.createElement('span');
    timeEl.className = 'tv-msg-time';
    timeEl.textContent = this.formatTime(msg.timestamp);
    wrapper.appendChild(timeEl);

    this.messagesContainer.appendChild(wrapper);
    this.scrollToBottom();
  }

  showTyping(show: boolean): void {
    if (this.typingIndicator) {
      this.typingIndicator.classList.toggle('tv-visible', show);
      if (show) this.scrollToBottom();
    }
  }

  setConnectionStatus(connected: boolean): void {
    const dot = this.chatWindow?.querySelector('.tv-status-dot');
    const text = this.chatWindow?.querySelector('.tv-status-text');
    if (dot) {
      dot.classList.toggle('tv-offline', !connected);
    }
    if (text) {
      text.textContent = connected ? 'Online' : 'Offline';
    }
  }

  private scrollToBottom(): void {
    if (this.messagesContainer) {
      requestAnimationFrame(() => {
        this.messagesContainer!.scrollTop = this.messagesContainer!.scrollHeight;
      });
    }
  }

  private formatTime(isoString: string): string {
    const now = Date.now();
    const then = new Date(isoString).getTime();
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return 'upravo';
    if (diffMin < 60) return `pre ${diffMin} min`;
    const hours = Math.floor(diffMin / 60);
    if (hours < 24) return `pre ${hours}h`;
    return new Date(isoString).toLocaleDateString();
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  private linkify(text: string): string {
    const urlRegex = /(https?:\/\/[^\s<>"']+)/g;
    const parts = text.split(urlRegex);
    return parts
      .map(part =>
        urlRegex.test(part)
          ? `<a href="${this.escapeHtml(part)}" target="_blank" rel="noopener noreferrer">${this.escapeHtml(part)}</a>`
          : this.escapeHtml(part)
      )
      .join('');
  }
}
