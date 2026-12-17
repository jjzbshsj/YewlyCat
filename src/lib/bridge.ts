/**
 * 与 MAIN world 桥的通信客户端（运行在 isolated world）。
 * 设计要点：命名空间前缀、请求 id 配对、超时 reject、只接受同窗口消息。
 */
const NS = 'yewlycat';

export interface BridgeEvent {
  type: 'player-state' | 'rate' | 'progress' | 'ready' | 'navigate' | 'audio-error';
  payload?: Record<string, unknown>;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, Pending>();
const eventListeners = new Set<(event: BridgeEvent) => void>();
let seq = 0;
let ready = false;
let lastLatency = -1;
const readyWaiters = new Set<() => void>();

function markReady(): void {
  if (ready) return;
  ready = true;
  for (const waiter of readyWaiters) waiter();
  readyWaiters.clear();
}

function dispatchEvent(event: BridgeEvent): void {
  if (event.type === 'ready') markReady();
  for (const listener of eventListeners) {
    try {
      listener(event);
    } catch (error) {
      console.error('[YewlyCat:bridge] listener error', error);
    }
  }
}

function handleMessage(event: MessageEvent): void {
  if (event.source !== window) return;
  const data = event.data as Record<string, unknown> | null;
  if (!data || data.__yc !== NS) return;

  if (data.type === 'ready') {
    markReady();
    return;
  }
  if (data.type === 'event' && data.event) {
    dispatchEvent(data.event as BridgeEvent);
    return;
  }
  // 忽略本端发出的请求消息：window.postMessage 会回送给同窗口的监听器，
  // 若当成响应处理会用 undefined 提前兑现 pending，导致所有 call 都拿到空结果
  if (data.type === 'call' || data.type === 'ping') return;
  const id = typeof data.id === 'string' ? data.id : null;
  if (!id) return;
  // 桥在 ping 响应里带回 ready，避免首轮 ready 事件早于监听器注册而丢失
  const result = data.result as { ready?: boolean } | undefined;
  if (result && result.ready) markReady();
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  clearTimeout(entry.timer);
  if (data.error) entry.reject(new Error(String(data.error)));
  else entry.resolve(data.result);
}

let installed = false;

function install(): void {
  if (installed) return;
  installed = true;
  window.addEventListener('message', handleMessage);
  // 首轮握手：桥可能晚于 content script 注入，重试到就绪为止
  void waitReady(6000);
}

export function waitReady(timeout = 6000): Promise<boolean> {
  install();
  if (ready) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const start = Date.now();
    let attempts = 0;
    const onReady = () => {
      clearInterval(timer);
      resolve(true);
    };
    const timer = setInterval(() => {
      attempts += 1;
      window.postMessage({ __yc: NS, type: 'ping', id: `ping-${attempts}` }, '*');
      if (ready) {
        clearInterval(timer);
        resolve(true);
        return;
      }
      if (Date.now() - start > timeout) {
        clearInterval(timer);
        readyWaiters.delete(onReady);
        resolve(false);
      }
    }, 200);
    readyWaiters.add(onReady);
  });
}

export function isBridgeReady(): boolean {
  return ready;
}

export function bridgeLatency(): number {
  return lastLatency;
}

export async function call<T = unknown>(method: string, params?: Record<string, unknown>, timeout = 4000): Promise<T> {
  install();
  if (!ready) {
    const ok = await waitReady(3000);
    if (!ok) throw new Error('播放器桥未就绪（MAIN world 脚本可能被页面 CSP 拦截）');
  }
  const id = `req-${++seq}`;
  const started = performance.now();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`调用超时：${method}`));
    }, timeout);
    pending.set(id, {
      resolve: (value) => {
        lastLatency = Math.round(performance.now() - started);
        resolve(value as T);
      },
      reject,
      timer,
    });
    window.postMessage({ __yc: NS, type: 'call', id, method, params: params ?? {} }, '*');
  });
}

export function onBridgeEvent(listener: (event: BridgeEvent) => void): () => void {
  install();
  eventListeners.add(listener);
  return () => eventListeners.delete(listener);
}
