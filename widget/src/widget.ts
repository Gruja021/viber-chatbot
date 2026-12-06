import { ChatUI } from './chat-ui';
import { SocketClient } from './socket-client';
import { getOrCreateSessionId } from './session';
import { WidgetConfig } from './types';

const DEFAULT_COLOR = '#7C3AED';

(function () {
  // Find the script tag
  const scriptTag = document.currentScript as HTMLScriptElement | null;
  if (!scriptTag) {
    console.error('[Tellvivo] Could not find script tag');
    return;
  }

  const tenantSlug = scriptTag.getAttribute('data-tenant');
  if (!tenantSlug) {
    console.error('[Tellvivo] Missing data-tenant attribute');
    return;
  }

  const dataColor = scriptTag.getAttribute('data-color');
  const dataBottomOffset = scriptTag.getAttribute('data-bottom-offset');
  const bottomOffset = dataBottomOffset ? parseInt(dataBottomOffset, 10) : null;

  // Determine server URL from script src
  const scriptSrc = scriptTag.src;
  const serverUrl = new URL(scriptSrc).origin;

  // Initialize
  init(tenantSlug, dataColor, bottomOffset, serverUrl);
})();

async function init(tenantSlug: string, dataColor: string | null, bottomOffset: number | null, serverUrl: string): Promise<void> {
  // 1. Fetch tenant config
  let firmName = 'Support';
  let widgetColor: string | null = null;
  let configBottomOffset: number | null = null;

  try {
    const res = await fetch(`${serverUrl}/api/web/config/${tenantSlug}`);
    if (res.ok) {
      const data = await res.json();
      firmName = data.firm_name || firmName;
      widgetColor = data.widget_color;
      configBottomOffset = data.widget_bottom_offset ?? null;
    }
  } catch (err) {
    console.warn('[Tellvivo] Failed to fetch config, using defaults');
  }

  // 2. Resolve color (priority: data-color > widget_color > theme-color meta > default)
  const resolvedColor = resolveColor(dataColor, widgetColor);

  // data-bottom-offset attribute overrides config from API
  const resolvedBottomOffset = bottomOffset ?? configBottomOffset;

  const config: WidgetConfig = {
    tenantSlug,
    dataColor,
    firmName,
    widgetColor: resolvedColor,
    bottomOffset: resolvedBottomOffset,
  };

  // 3. Create host element and UI
  const host = document.createElement('div');
  host.id = 'tellvivo-widget';
  document.body.appendChild(host);

  const chatUI = new ChatUI(host, config);

  // 4. Get/create session
  const sessionId = getOrCreateSessionId(tenantSlug);

  // 5. Connect Socket.io
  const socketClient = new SocketClient({
    serverUrl,
    tenantSlug,
    sessionId,
    onMessage: (msg) => {
      chatUI.addMessage({
        text: msg.text,
        message_type: msg.message_type as any || 'text',
        sender: msg.sender,
        timestamp: msg.timestamp,
      });
    },
    onWelcome: (data) => {
      chatUI.addMessage({
        text: data.text,
        message_type: 'text',
        sender: 'bot',
        timestamp: new Date().toISOString(),
      });
    },
    onTyping: (data) => {
      chatUI.showTyping(data.isTyping);
    },
    onConnect: () => {
      chatUI.setConnectionStatus(true);
    },
    onDisconnect: () => {
      chatUI.setConnectionStatus(false);
    },
    onError: (msg) => {
      console.error('[Tellvivo]', msg);
    },
  });

  // 6. Wire up send
  chatUI.onSendMessage = (text: string) => {
    socketClient.sendMessage(text);
  };
}

function resolveColor(dataColor: string | null, widgetColor: string | null): string {
  // Priority 1: data-color attribute
  if (dataColor && isValidHexColor(dataColor)) return dataColor;

  // Priority 2: widget_color from API
  if (widgetColor && isValidHexColor(widgetColor)) return widgetColor;

  // Priority 3: meta theme-color
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const content = meta.getAttribute('content');
    if (content && isValidHexColor(content)) return content;
  }

  // Priority 4: default
  return DEFAULT_COLOR;
}

function isValidHexColor(color: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(color);
}
