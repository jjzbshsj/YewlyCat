import { describe, expect, it } from 'vitest';
import {
  bindingFromEvent,
  detectConflict,
  matchesCombo,
  parseCombo,
  prettyBinding,
  sameCombo,
} from '@/lib/shortcuts';

type KeyLike = Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'shiftKey' | 'metaKey' | 'code'>;

function key(init: Partial<KeyLike>): KeyboardEvent {
  return {
    altKey: false,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    code: '',
    ...init,
  } as KeyboardEvent;
}

describe('parseCombo', () => {
  it('解析修饰键与字母键', () => {
    expect(parseCombo('Alt+Shift+S')).toEqual({
      alt: true,
      ctrl: false,
      shift: true,
      meta: false,
      key: 'KeyS',
    });
  });

  it('解析符号与方向键', () => {
    expect(parseCombo('Alt+Comma')?.key).toBe('Comma');
    expect(parseCombo('Alt+ArrowUp')?.key).toBe('ArrowUp');
    expect(parseCombo('Alt+0')?.key).toBe('Digit0');
  });

  it('拒绝没有主键的组合', () => {
    expect(parseCombo('Alt+Shift')).toBeNull();
    expect(parseCombo('')).toBeNull();
  });
});

describe('matchesCombo', () => {
  it('修饰键必须完全一致', () => {
    expect(matchesCombo(key({ altKey: true, shiftKey: true, code: 'KeyS' }), 'Alt+Shift+S')).toBe(true);
    expect(matchesCombo(key({ altKey: true, code: 'KeyS' }), 'Alt+Shift+S')).toBe(false);
    expect(matchesCombo(key({ altKey: true, shiftKey: true, code: 'KeyK' }), 'Alt+Shift+S')).toBe(false);
  });

  it('使用物理键位匹配，不受布局影响', () => {
    const event = key({ code: 'KeyK', shiftKey: true });
    expect(matchesCombo(event, 'Shift+K')).toBe(true);
  });
});

describe('conflict detection', () => {
  it('命中 YouTube 原生快捷键', () => {
    const conflict = detectConflict('Shift+N');
    expect(conflict?.kind).toBe('youtube');
  });

  it('命中浏览器快捷键', () => {
    expect(detectConflict('Ctrl+T')?.kind).toBe('browser');
  });

  it('带 Alt 的组合默认不冲突', () => {
    expect(detectConflict('Alt+ArrowUp')).toBeNull();
    expect(detectConflict('Alt+Shift+S')).toBeNull();
  });
});

describe('展示与录制', () => {
  it('格式化绑定用于界面展示', () => {
    expect(prettyBinding('Alt+Shift+S')).toBe('Shift + Alt + S');
    expect(prettyBinding('Alt+ArrowUp')).toBe('Alt + ↑');
  });

  it('录制按键时忽略单独按下的修饰键', () => {
    expect(bindingFromEvent(key({ code: 'ShiftLeft', shiftKey: true }))).toBeNull();
    expect(bindingFromEvent(key({ code: 'KeyS', altKey: true, shiftKey: true }))).toBe('Shift+Alt+S');
  });

  it('解析后再比较保持等价', () => {
    const event = key({ code: 'KeyS', altKey: true, shiftKey: true });
    const recorded = bindingFromEvent(event);
    expect(recorded).toBeTruthy();
    expect(sameCombo(parseCombo(recorded as string)!, parseCombo('Alt+Shift+S')!)).toBe(true);
  });
});
