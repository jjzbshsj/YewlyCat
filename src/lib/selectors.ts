/**
 * 选择器集中管理。
 * 规则：优先 id -> ytd-* 自定义元素 -> aria 属性；禁止使用 style-scope / 哈希类名。
 * 每个目标给 2~4 个备选，按顺序尝试，全部失败时记录 miss 供诊断面板展示。
 */
export const SELECTORS = {
  player: ['#movie_player', 'ytd-player #movie_player', '.html5-video-player'],
  video: ['#movie_player video.video-stream', 'video.html5-main-video', '#movie_player video'],
  comments: ['#comments', 'ytd-comments#comments', '#sections #comments'],
  commentThread: ['ytd-comment-thread-renderer'],
  commentRenderer: ['ytd-comment-renderer'],
  commentReplies: ['#replies', 'ytd-comment-replies-renderer #replies'],
  commentContent: ['#content-text', 'yt-formatted-string#content-text'],
  richGrid: ['ytd-rich-grid-renderer', '#contents.ytd-rich-grid-renderer'],
  richItem: ['ytd-rich-item-renderer'],
  videoRenderer: ['ytd-video-renderer', 'ytd-grid-video-renderer'],
  watchFlexy: ['ytd-watch-flexy'],
  secondary: ['#secondary', '#secondary-inner'],
  guide: ['#guide', 'ytd-guide-renderer'],
  miniGuide: ['ytd-mini-guide-renderer'],
  replyButton: ['#more-replies', 'ytd-comment-replies-renderer #more-replies'],
  autoplayToggle: ['.ytp-autonav-toggle-button', 'button.ytp-autonav-toggle-button'],
  likeButton: ['#like-button', 'ytd-segmented-like-dislike-button-renderer #like-button'],
  thumbnail: ['#thumbnail', 'a#thumbnail'],
} as const;

export type SelectorKey = keyof typeof SELECTORS;

interface Stat {
  hit: number;
  miss: number;
}

const stats = new Map<SelectorKey, Stat>();

function bump(key: SelectorKey, field: keyof Stat): void {
  const cur = stats.get(key) ?? { hit: 0, miss: 0 };
  cur[field] += 1;
  stats.set(key, cur);
}

export function pick(key: SelectorKey, root: ParentNode = document): Element | null {
  for (const selector of SELECTORS[key]) {
    const el = root.querySelector(selector);
    if (el) {
      bump(key, 'hit');
      return el;
    }
  }
  bump(key, 'miss');
  return null;
}

export function pickAll(key: SelectorKey, root: ParentNode = document): Element[] {
  for (const selector of SELECTORS[key]) {
    const list = root.querySelectorAll(selector);
    if (list.length > 0) {
      bump(key, 'hit');
      return Array.from(list);
    }
  }
  bump(key, 'miss');
  return [];
}

export function pickFrom(selectors: readonly string[], root: ParentNode = document): Element | null {
  for (const selector of selectors) {
    const el = root.querySelector(selector);
    if (el) return el;
  }
  return null;
}

export interface SelectorStatEntry {
  key: SelectorKey;
  hit: number;
  miss: number;
}

export function selectorStats(): SelectorStatEntry[] {
  const entries: SelectorStatEntry[] = [];
  for (const [key, stat] of stats) {
    entries.push({ key, hit: stat.hit, miss: stat.miss });
  }
  return entries.sort((a, b) => b.miss - a.miss);
}
