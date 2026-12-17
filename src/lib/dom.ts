/**
 * DOM 工具：等待元素、批量观察、样式注入、节流。
 * 目标是让各模块少写样板代码，同时把 MutationObserver 数量控制在可诊断的范围内。
 */

export interface WaitOptions {
  root?: ParentNode;
  timeout?: number;
  signal?: AbortSignal;
}

export function waitFor<T extends Element = HTMLElement>(selector: string, options: WaitOptions = {}): Promise<T | null> {
  const { root = document, timeout = 8000, signal } = options;
  const found = root.querySelector<T>(selector);
  if (found) return Promise.resolve(found);

  return new Promise<T | null>((resolve) => {
    let done = false;
    const finish = (el: T | null) => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve(el);
    };
    const onAbort = () => finish(null);
    const observer = new MutationObserver(() => {
      const el = root.querySelector<T>(selector);
      if (el) finish(el);
    });
    observer.observe(root instanceof Document ? document.documentElement : root, {
      childList: true,
      subtree: true,
    });
    const timer = setTimeout(() => finish(null), timeout);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface ObserveOptions {
  root?: Node;
  filter?: (mutations: MutationRecord[]) => boolean;
  attributes?: boolean;
  attributeFilter?: string[];
}

/** 合并同一帧内的多次 DOM 变更，只触发一次回调 */
export function observeDom(handler: () => void, options: ObserveOptions = {}): () => void {
  const { root = document.documentElement, filter, attributes = false, attributeFilter } = options;
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      handler();
    });
  };
  const observer = new MutationObserver((mutations) => {
    if (filter && !filter(mutations)) return;
    schedule();
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes,
    attributeFilter,
  });
  return () => observer.disconnect();
}

export function injectStyle(id: string, css: string): HTMLStyleElement {
  const existing = document.getElementById(id) as HTMLStyleElement | null;
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return existing;
  }
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  (document.head ?? document.documentElement).appendChild(style);
  return style;
}

export function removeStyle(id: string): void {
  document.getElementById(id)?.remove();
}

export function setHtmlFlag(name: string, value: string | null): void {
  const root = document.documentElement;
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function throttle<T extends (...args: never[]) => void>(fn: T, wait: number): T {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  return function (this: unknown, ...args: Parameters<T>) {
    const now = Date.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      last = now;
      fn.apply(this, args as never);
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now();
        timer = null;
        fn.apply(this, args as never);
      }, remaining);
    }
  } as T;
}

export function debounce<T extends (...args: never[]) => void>(fn: T, wait: number): T {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return function (this: unknown, ...args: Parameters<T>) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args as never);
    }, wait);
  } as T;
}
