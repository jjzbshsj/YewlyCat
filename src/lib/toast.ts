/**
 * 轻量提示条（Shadow DOM 隔离，避免被 YouTube 全局样式影响，也不影响页面焦点）。
 */
export type ToastTone = 'info' | 'warn' | 'error';

export interface ToastOptions {
  duration?: number;
  tone?: ToastTone;
}

const STYLE = `
:host { all: initial; }
.wrap {
  position: fixed;
  left: 20px;
  bottom: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 2147483646;
  pointer-events: none;
  font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans SC", sans-serif;
}
.toast {
  max-width: 360px;
  padding: 9px 14px;
  border-radius: 10px;
  background: rgba(15, 15, 15, 0.94);
  color: #f1f1f1;
  font-size: 13px;
  line-height: 1.45;
  letter-spacing: 0.1px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
  border: 1px solid rgba(255, 255, 255, 0.12);
  animation: yc-in 160ms ease-out;
}
.toast[data-tone="warn"] { border-color: rgba(255, 196, 0, 0.55); }
.toast[data-tone="error"] { border-color: rgba(255, 84, 84, 0.6); }
.toast.is-out { animation: yc-out 160ms ease-in forwards; }
@keyframes yc-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@keyframes yc-out { to { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) {
  .toast, .toast.is-out { animation: none; }
}
`;

let root: ShadowRoot | null = null;
let container: HTMLElement | null = null;

function ensureRoot(): ShadowRoot | null {
  if (root) return root;
  if (!document.body && !document.documentElement) return null;
  const host = document.createElement('div');
  host.id = 'yewlycat-toast-host';
  host.setAttribute('aria-live', 'polite');
  host.setAttribute('aria-atomic', 'false');
  root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  container = document.createElement('div');
  container.className = 'wrap';
  root.append(style, container);
  (document.body ?? document.documentElement).appendChild(host);
  return root;
}

export function showToast(message: string, options: ToastOptions = {}): void {
  const shadow = ensureRoot();
  if (!shadow || !container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.dataset.tone = options.tone ?? 'info';
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  container.appendChild(toast);

  const duration = options.duration ?? 2600;
  const remove = () => {
    toast.classList.add('is-out');
    setTimeout(() => toast.remove(), 200);
  };
  const timer = setTimeout(remove, duration);
  toast.addEventListener('click', () => {
    clearTimeout(timer);
    remove();
  });
}
