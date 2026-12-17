import { call } from '@/lib/bridge';
import { observeDom } from '@/lib/dom';
import { pick } from '@/lib/selectors';
import { showToast } from '@/lib/toast';
import type { ModuleDef } from '../types';

const TS_RE = /(?<![\d:])(\d{1,3}:\d{2}(?::\d{2})?)(?![\d:])/g;

function toSeconds(text: string): number {
  const parts = text.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.some((value) => !Number.isFinite(value))) return Number.NaN;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return Number.NaN;
}

/**
 * 评论时间戳跳转（F3-4）：把 mm:ss / h:mm:ss 文本包成可点击链接，点击后驱动播放器定位。
 * 用事件委托而不是逐个元素绑事件，避免评论重渲染后监听丢失。
 */
const def: ModuleDef = {
  id: 'comments.timestampJump',
  label: '评论时间戳跳转',
  scope: 'comments',
  enabled: (settings) => settings.comments.timestampJump,
  create() {
    let offDom: (() => void) | null = null;
    let offClick: (() => void) | null = null;
    let destroyed = false;
    let linked = 0;

    function linkify(root: HTMLElement): void {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const targets: Text[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const text = node.nodeValue ?? '';
        TS_RE.lastIndex = 0;
        if (!TS_RE.test(text)) continue;
        if (node.parentElement?.closest('a')) continue;
        targets.push(node);
      }
      TS_RE.lastIndex = 0;

      for (const node of targets) {
        const text = node.nodeValue ?? '';
        const fragment = document.createDocumentFragment();
        let cursor = 0;
        TS_RE.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = TS_RE.exec(text)) !== null) {
          if (match.index > cursor) {
            fragment.appendChild(document.createTextNode(text.slice(cursor, match.index)));
          }
          const anchor = document.createElement('a');
          anchor.className = 'yc-ts';
          anchor.setAttribute('role', 'button');
          anchor.tabIndex = 0;
          anchor.dataset.ycTime = String(toSeconds(match[1]));
          anchor.textContent = match[1];
          fragment.appendChild(anchor);
          cursor = match.index + match[1].length;
          linked += 1;
        }
        if (cursor < text.length) fragment.appendChild(document.createTextNode(text.slice(cursor)));
        node.replaceWith(fragment);
      }
      TS_RE.lastIndex = 0;
    }

    function scan(): void {
      if (destroyed) return;
      const root = pick('comments') as HTMLElement | null;
      if (!root) return;
      for (const comment of Array.from(root.querySelectorAll<HTMLElement>('ytd-comment-renderer'))) {
        if (comment.hasAttribute('data-yc-ts')) continue;
        comment.setAttribute('data-yc-ts', '1');
        const body = comment.querySelector<HTMLElement>('#content-text');
        if (body) linkify(body);
      }
    }

    async function seek(seconds: number): Promise<void> {
      if (!Number.isFinite(seconds)) return;
      try {
        await call('player.seekTo', { seconds });
        showToast(`已跳转到 ${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`, {
          duration: 1200,
        });
      } catch (error) {
        showToast(`跳转失败：${(error as Error).message}`, { tone: 'error' });
      }
    }

    return {
      init() {
        scan();
        offDom = observeDom(scan, { filter: (mutations) => mutations.some((m) => m.addedNodes.length > 0) });

        const onClick = (event: MouseEvent) => {
          const anchor = (event.target as HTMLElement | null)?.closest<HTMLElement>('.yc-ts');
          if (!anchor) return;
          event.preventDefault();
          void seek(Number(anchor.dataset.ycTime));
        };
        const onKey = (event: KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          const anchor = (event.target as HTMLElement | null)?.closest<HTMLElement>('.yc-ts');
          if (!anchor) return;
          event.preventDefault();
          void seek(Number(anchor.dataset.ycTime));
        };
        document.addEventListener('click', onClick, true);
        document.addEventListener('keydown', onKey, true);
        offClick = () => {
          document.removeEventListener('click', onClick, true);
          document.removeEventListener('keydown', onKey, true);
        };
      },
      destroy() {
        destroyed = true;
        offDom?.();
        offClick?.();
        for (const el of Array.from(document.querySelectorAll('[data-yc-ts]'))) el.removeAttribute('data-yc-ts');
        if (linked > 0) {
          // 链接本身随评论重渲染自然消失，这里不做反向替换以免破坏页面状态
          linked = 0;
        }
      },
    };
  },
};

export default def;
