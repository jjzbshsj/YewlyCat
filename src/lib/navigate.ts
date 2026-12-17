/**
 * SPA 导航感知。
 * YouTube 全程无刷新，必须依赖官方事件 + history 兜底，否则模块只在首屏生效。
 */
export type PageType = 'home' | 'watch' | 'search' | 'channel' | 'playlist' | 'other';

export interface NavEvent {
  href: string;
  url: URL;
  page: PageType;
  initial: boolean;
}

export function detectPageType(url: URL): PageType {
  const path = url.pathname;
  if (path === '/watch') return 'watch';
  if (path === '/results') return 'search';
  if (path === '/playlist') return 'playlist';
  if (path === '/' || path === '/feed/trending' || path === '/feed/subscriptions') return 'home';
  if (path.startsWith('/@') || path.startsWith('/channel/') || path.startsWith('/c/') || path.startsWith('/user/')) {
    return 'channel';
  }
  return 'other';
}

export function videoIdFromUrl(url: URL): string | null {
  if (url.pathname === '/watch') return url.searchParams.get('v');
  if (url.pathname.startsWith('/shorts/')) return url.pathname.split('/')[2] ?? null;
  return null;
}

type Handler = (event: NavEvent) => void;

const handlers = new Set<Handler>();
let started = false;
let lastHref = '';
let timer: ReturnType<typeof setInterval> | null = null;
/** 首屏初始化发生在 load 之前时，加载完成后再补一次，等播放器真正就绪 */
let firstEmitDuringLoading = false;

function emit(force = false): void {
  const href = location.href;
  if (firstEmitDuringLoading && force) firstEmitDuringLoading = false;
  if (!force && href === lastHref) return;
  if (!lastHref && document.readyState !== 'complete') firstEmitDuringLoading = true;
  const isInitial = lastHref === '';
  lastHref = href;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return;
  }
  const event: NavEvent = { href, url, page: detectPageType(url), initial: isInitial };
  for (const handler of handlers) {
    try {
      handler(event);
    } catch (error) {
      console.error('[YewlyCat:navigate] handler failed', error);
    }
  }
}

/** 通知所有监听者"导航即将离开"：用于在卸载前保存滚动位置等 */
type LeaveHandler = () => void;
const leaveHandlers = new Set<LeaveHandler>();

export function onLeave(handler: LeaveHandler): () => void {
  leaveHandlers.add(handler);
  return () => leaveHandlers.delete(handler);
}

function emitLeave(): void {
  for (const handler of leaveHandlers) {
    try {
      handler();
    } catch (error) {
      console.error('[YewlyCat:navigate] leave handler failed', error);
    }
  }
}

export function startNavigationWatch(): void {
  if (started) return;
  started = true;

  // SPA 内部导航：start 时先让模块做清理/保存，finish 时再初始化
  document.addEventListener('yt-navigate-start', () => emitLeave(), true);
  document.addEventListener('yt-navigate-finish', () => emit(), true);
  window.addEventListener('popstate', () => emit(), true);

  // MAIN world 桥在重写 history 后转发的事件
  document.addEventListener('yewlycat:navigate', () => emit(), true);

  // 兜底轮询：部分 YouTube 版本在筛选/切频道时不触发 navigate-finish
  timer = setInterval(() => {
    if (!lastHref) return; // 首屏还没初始化，交给 load / navigate-finish
    emit();
  }, 1200);

  // 首屏初始化：等页面加载完成再跑模块，避免 #movie_player / video 尚未创建
  const onReady = () => {
    if (firstEmitDuringLoading) {
      emit(true);
      return;
    }
    emit();
  };

  if (document.readyState === 'complete') {
    emit();
  } else {
    window.addEventListener('load', onReady, { once: true });
    // 兜底：某些环境下 load 可能被错过
    setTimeout(onReady, 3000);
  }
}

export function stopNavigationWatch(): void {
  if (timer) clearInterval(timer);
  timer = null;
  started = false;
  handlers.clear();
  leaveHandlers.clear();
}

export function onNavigate(handler: Handler): () => void {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

export function currentPage(): PageType {
  return detectPageType(new URL(location.href));
}
