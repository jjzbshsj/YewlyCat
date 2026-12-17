/**
 * 快捷键：解析 "Alt+Shift+S" 这类字符串，与 KeyboardEvent 做严格匹配。
 * 使用 event.code（物理键位），避免不同键盘布局/输入法导致错配。
 */

export interface Combo {
  alt: boolean;
  ctrl: boolean;
  shift: boolean;
  meta: boolean;
  key: string;
}

const PUNCT: Record<string, string> = {
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  '-': 'Minus',
  '=': 'Equal',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  "'": 'Quote',
  '`': 'Backquote',
};

export function normalizeKey(token: string): string {
  const t = token.trim();
  if (/^[a-z]$/i.test(t)) return `Key${t.toUpperCase()}`;
  if (/^\d$/.test(t)) return `Digit${t}`;
  if (PUNCT[t]) return PUNCT[t];
  const lower = t.toLowerCase();
  if (lower === 'space' || t === ' ') return 'Space';
  const named: Record<string, string> = {
    comma: 'Comma',
    period: 'Period',
    slash: 'Slash',
    semicolon: 'Semicolon',
    minus: 'Minus',
    equal: 'Equal',
    arrowup: 'ArrowUp',
    arrowdown: 'ArrowDown',
    arrowleft: 'ArrowLeft',
    arrowright: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    esc: 'Escape',
    escape: 'Escape',
    enter: 'Enter',
    tab: 'Tab',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    backspace: 'Backspace',
    delete: 'Delete',
  };
  return named[lower] ?? t;
}

export function parseCombo(input: string): Combo | null {
  if (!input) return null;
  const parts = input
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const combo: Combo = { alt: false, ctrl: false, shift: false, meta: false, key: '' };
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'alt' || lower === 'option') combo.alt = true;
    else if (lower === 'ctrl' || lower === 'control') combo.ctrl = true;
    else if (lower === 'shift') combo.shift = true;
    else if (lower === 'meta' || lower === 'cmd' || lower === 'command') combo.meta = true;
    else combo.key = normalizeKey(part);
  }
  if (!combo.key) return null;
  return combo;
}

export function comboFromEvent(event: KeyboardEvent): Combo {
  return {
    alt: event.altKey,
    ctrl: event.ctrlKey,
    shift: event.shiftKey,
    meta: event.metaKey,
    key: event.code || normalizeKey(event.key),
  };
}

export function sameCombo(a: Combo, b: Combo): boolean {
  return a.alt === b.alt && a.ctrl === b.ctrl && a.shift === b.shift && a.meta === b.meta && a.key === b.key;
}

export function matchesCombo(event: KeyboardEvent, binding: string): boolean {
  const combo = parseCombo(binding);
  if (!combo) return false;
  const current = comboFromEvent(event);
  if (current.key === 'Unidentified') return false;
  return sameCombo(current, combo);
}

const KEY_LABEL: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Quote: "'",
  Backquote: '`',
  Space: 'Space',
  Escape: 'Esc',
};

export function keyLabel(code: string): string {
  if (KEY_LABEL[code]) return KEY_LABEL[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

export function prettyBinding(binding: string): string {
  const combo = parseCombo(binding);
  if (!combo) return binding;
  const parts: string[] = [];
  if (combo.ctrl) parts.push('Ctrl');
  if (combo.shift) parts.push('Shift');
  if (combo.alt) parts.push('Alt');
  if (combo.meta) parts.push('Meta');
  parts.push(keyLabel(combo.key));
  return parts.join(' + ');
}

/** 用于"按下即记录"的输入控件 */
export function bindingFromEvent(event: KeyboardEvent): string | null {
  const code = event.code;
  if (!code || code === 'Unidentified') return null;
  // 单独按下的纯修饰键不记录
  if (/^(Alt|Control|Shift|Meta)(Left|Right)$/.test(code)) return null;
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.shiftKey) parts.push('Shift');
  if (event.altKey) parts.push('Alt');
  if (event.metaKey) parts.push('Meta');
  parts.push(keyLabel(code));
  return parts.join('+');
}

export interface ShortcutConflict {
  binding: string;
  label: string;
  kind: 'youtube' | 'browser';
}

const YOUTUBE_SHORTCUTS: Array<[string, string]> = [
  ['K', '播放 / 暂停'],
  ['Space', '播放 / 暂停'],
  ['J', '后退 10 秒'],
  ['L', '前进 10 秒'],
  ['ArrowLeft', '后退 5 秒'],
  ['ArrowRight', '前进 5 秒'],
  ['F', '全屏'],
  ['T', '剧场模式'],
  ['I', '迷你播放器'],
  ['M', '静音'],
  ['C', '字幕开关'],
  ['Shift+N', '下一个视频'],
  ['Shift+P', '上一个视频'],
  ['Home', '回到开头'],
  ['End', '跳到结尾'],
  ['0', '跳到 0%'],
  ['1', '跳到 10%'],
  ['2', '跳到 20%'],
  ['3', '跳到 30%'],
  ['4', '跳到 40%'],
  ['5', '跳到 50%'],
  ['6', '跳到 60%'],
  ['7', '跳到 70%'],
  ['8', '跳到 80%'],
  ['9', '跳到 90%'],
];

const BROWSER_SHORTCUTS: Array<[string, string]> = [
  ['Ctrl+T', '新建标签页'],
  ['Ctrl+W', '关闭标签页'],
  ['Ctrl+N', '新建窗口'],
  ['Ctrl+Shift+T', '恢复关闭的标签页'],
  ['Ctrl+Tab', '切换标签页'],
  ['Ctrl+L', '聚焦地址栏'],
  ['Ctrl+D', '收藏本页'],
  ['Ctrl+R', '刷新页面'],
  ['Ctrl+F', '页面内查找'],
  ['Alt+F4', '关闭窗口'],
  ['F5', '刷新'],
  ['F11', '全屏'],
  ['F12', '开发者工具'],
];

export function detectConflict(binding: string): ShortcutConflict | null {
  const combo = parseCombo(binding);
  if (!combo) return null;
  const testEvent = (spec: string): boolean => {
    const parsed = parseCombo(spec);
    return parsed ? sameCombo(parsed, combo) : false;
  };
  for (const [spec, label] of BROWSER_SHORTCUTS) {
    if (testEvent(spec)) return { binding: spec, label, kind: 'browser' };
  }
  for (const [spec, label] of YOUTUBE_SHORTCUTS) {
    if (testEvent(spec)) return { binding: spec, label, kind: 'youtube' };
  }
  return null;
}

export function allYouTubeShortcuts(): Array<{ binding: string; label: string }> {
  return YOUTUBE_SHORTCUTS.map(([binding, label]) => ({ binding, label }));
}
