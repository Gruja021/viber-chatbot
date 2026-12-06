export function getStyles(color: string, bottomOffset?: number | null): string {
  const bubbleBottom = bottomOffset ?? 24;
  const bubbleBottomMobile = bottomOffset ?? 16;
  const chatBottom = bubbleBottom + 76; // bubble height (60) + gap (16)
  // Derive a darker shade for hover/gradients
  const darkerColor = adjustBrightness(color, -20);
  const lighterColor = adjustBrightness(color, 40);
  const alphaColor = hexToRgba(color, 0.1);

  return `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: #1a1a1a;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    /* Bubble button */
    .tv-bubble {
      position: fixed;
      bottom: ${bubbleBottom}px;
      right: 24px;
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: linear-gradient(135deg, ${color}, ${darkerColor});
      border: none;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(0,0,0,0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2147483646;
      transition: transform 0.3s ease, box-shadow 0.3s ease;
      animation: tv-scale-in 0.3s ease forwards;
    }
    .tv-bubble:hover {
      transform: scale(1.1);
      box-shadow: 0 6px 24px rgba(0,0,0,0.3);
    }
    .tv-bubble:active {
      transform: scale(0.95);
    }
    .tv-bubble svg {
      width: 28px;
      height: 28px;
      fill: white;
    }
    .tv-bubble.tv-hidden { display: none; }

    /* Chat window */
    .tv-chat-window {
      position: fixed;
      bottom: ${chatBottom}px;
      right: 24px;
      width: 380px;
      height: 520px;
      background: #fff;
      border-radius: 16px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.12);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      z-index: 2147483647;
      opacity: 0;
      transform: translateY(20px) scale(0.95);
      transition: opacity 0.3s ease, transform 0.3s ease;
      pointer-events: none;
    }
    .tv-chat-window.tv-open {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
    }

    /* Header */
    .tv-header {
      background: linear-gradient(135deg, ${color}, ${darkerColor});
      color: white;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
      backdrop-filter: blur(10px);
    }
    .tv-header-info {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .tv-header-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(255,255,255,0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      font-size: 14px;
    }
    .tv-header-text h3 {
      font-size: 15px;
      font-weight: 600;
      margin: 0;
    }
    .tv-header-status {
      font-size: 12px;
      opacity: 0.85;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .tv-status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #4ade80;
    }
    .tv-status-dot.tv-offline {
      background: #9ca3af;
    }
    .tv-header-actions {
      display: flex;
      gap: 4px;
    }
    .tv-header-btn {
      background: none;
      border: none;
      color: white;
      cursor: pointer;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s ease;
    }
    .tv-header-btn:hover {
      background: rgba(255,255,255,0.15);
    }
    .tv-header-btn svg {
      width: 18px;
      height: 18px;
      fill: white;
    }

    /* Messages area */
    .tv-messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      -webkit-overflow-scrolling: touch;
      scroll-behavior: smooth;
    }

    /* Message bubbles */
    .tv-msg {
      max-width: 75%;
      padding: 10px 14px;
      border-radius: 18px;
      font-size: 14px;
      line-height: 1.45;
      word-wrap: break-word;
      animation: tv-msg-in 0.25s ease forwards;
      position: relative;
    }
    .tv-msg.bot, .tv-msg.agent {
      align-self: flex-start;
      background: #f0f0f0;
      color: #1a1a1a;
      border-bottom-left-radius: 4px;
    }
    .tv-msg.user {
      align-self: flex-end;
      background: linear-gradient(135deg, ${color}, ${darkerColor});
      color: white;
      border-bottom-right-radius: 4px;
    }
    .tv-msg a {
      color: inherit;
      text-decoration: underline;
      word-break: break-all;
    }
    .tv-msg a:hover {
      opacity: 0.8;
    }
    .tv-msg.bot a, .tv-msg.agent a {
      color: ${color};
    }
    .tv-msg-time {
      font-size: 11px;
      opacity: 0.6;
      margin-top: 4px;
      display: block;
    }
    .tv-msg.user .tv-msg-time {
      text-align: right;
    }
    .tv-msg-avatar {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
      font-size: 12px;
      font-weight: 600;
      color: ${color};
    }
    .tv-msg-avatar-circle {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: ${alphaColor};
      color: ${color};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
    }

    /* Typing indicator */
    .tv-typing {
      align-self: flex-start;
      display: none;
      padding: 12px 16px;
      background: #f0f0f0;
      border-radius: 18px;
      border-bottom-left-radius: 4px;
    }
    .tv-typing.tv-visible {
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .tv-typing-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #999;
      animation: tv-bounce 1.4s infinite ease-in-out;
    }
    .tv-typing-dot:nth-child(2) { animation-delay: 0.16s; }
    .tv-typing-dot:nth-child(3) { animation-delay: 0.32s; }

    /* Input area */
    .tv-input-area {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-top: 1px solid #e5e5e5;
      flex-shrink: 0;
      background: #fff;
    }
    .tv-attach-btn {
      width: 44px;
      height: 44px;
      min-width: 44px;
      border-radius: 50%;
      border: none;
      background: none;
      cursor: not-allowed;
      opacity: 0.3;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .tv-attach-btn svg {
      width: 20px;
      height: 20px;
      fill: #666;
    }
    .tv-input {
      flex: 1;
      border: 1px solid #e0e0e0;
      border-radius: 24px;
      padding: 10px 16px;
      font-size: 14px;
      font-family: inherit;
      outline: none;
      resize: none;
      height: 44px;
      line-height: 22px;
      transition: border-color 0.2s ease;
    }
    .tv-input:focus {
      border-color: ${color};
    }
    .tv-input::placeholder {
      color: #aaa;
    }
    .tv-send-btn {
      width: 44px;
      height: 44px;
      min-width: 44px;
      border-radius: 50%;
      border: none;
      background: linear-gradient(135deg, ${color}, ${darkerColor});
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease, opacity 0.2s ease;
    }
    .tv-send-btn:hover {
      transform: scale(1.05);
    }
    .tv-send-btn:active {
      transform: scale(0.95);
    }
    .tv-send-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .tv-send-btn svg {
      width: 20px;
      height: 20px;
      fill: white;
    }

    /* Animations */
    @keyframes tv-scale-in {
      from { transform: scale(0); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }
    @keyframes tv-msg-in {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes tv-bounce {
      0%, 80%, 100% { transform: scale(0.6); }
      40% { transform: scale(1); }
    }

    /* Responsive: Tablet */
    @media (max-width: 768px) {
      .tv-chat-window {
        width: 340px;
        height: 480px;
      }
    }

    /* Responsive: Mobile */
    @media (max-width: 480px) {
      .tv-chat-window {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        max-height: 100vh;
        border-radius: 0;
        bottom: 0;
        right: 0;
      }
      .tv-bubble {
        width: 56px;
        height: 56px;
        bottom: ${bubbleBottomMobile}px;
        right: 16px;
      }
      .tv-msg { max-width: 85%; }
      .tv-input {
        height: 48px;
        font-size: 16px; /* prevents iOS auto-zoom */
      }
      .tv-send-btn {
        width: 48px;
        height: 48px;
        min-width: 48px;
      }
      .tv-input-area {
        padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px));
      }
    }

    /* Scrollbar styling */
    .tv-messages::-webkit-scrollbar {
      width: 6px;
    }
    .tv-messages::-webkit-scrollbar-track {
      background: transparent;
    }
    .tv-messages::-webkit-scrollbar-thumb {
      background: #ccc;
      border-radius: 3px;
    }
    .tv-messages::-webkit-scrollbar-thumb:hover {
      background: #aaa;
    }
  `;
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function adjustBrightness(hex: string, amount: number): string {
  const r = Math.max(0, Math.min(255, parseInt(hex.slice(1, 3), 16) + amount));
  const g = Math.max(0, Math.min(255, parseInt(hex.slice(3, 5), 16) + amount));
  const b = Math.max(0, Math.min(255, parseInt(hex.slice(5, 7), 16) + amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
