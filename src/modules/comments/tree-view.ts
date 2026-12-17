import { injectStyle, observeDom, removeStyle, setHtmlFlag } from '@/lib/dom';
import { pick } from '@/lib/selectors';
import type { ModuleDef } from '../types';

const STYLE_ID = 'yc-tree-style';
const STORAGE_PREFIX = 'yc:fold:';

/**
 * 评论树状化（F3-1）：
 * 不重建 DOM，只做两件事——回复缩进 + 每条线程一个折叠按钮，
 * 因此 YouTube 自己的"加载更多回复""排序"逻辑依然有效。
 */
const CSS = `
html[data-yc-tree="1"] ytd-comment-thread-renderer #replies ytd-comment-renderer {
  margin-left: 20px;
  padding-left: 12px;
  border-left: 2px solid var(--yt-spec-10-percent-layer, rgba(255,255,255,0.12));
}
html[data-yc-tree="1"] ytd-comment-thread-renderer[data-yc-collapsed="1"] #replies ytd-comment-renderer,
html[data-yc-tree="1"] ytd-comment-thread-renderer[data-yc-collapsed="1"] #replies ytd-continuation-item-renderer {
  display: none !important;
}
.yc-fold[data-state="collapsed"] { opacity: 0.75; }
`;

function threadKey(thread: Element): string {
  const author = thread.querySelector('#author-text')?.textContent?.trim() ?? '';
  const text = thread.querySelector('#content-text')?.textContent?.trim().slice(0, 40) ?? '';
  const raw = `${author}|${text}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

const def: ModuleDef = {
  id: 'comments.treeView',
  label: '评论树状折叠',
  scope: 'comments',
  enabled: (settings) => settings.comments.treeView,
  create() {
    let offDom: (() => void) | null = null;
    let destroyed = false;
    let count = 0;

    function enhance(thread: HTMLElement): void {
      if (thread.hasAttribute('data-yc-tree')) return;
      const replies = thread.querySelector('#replies');
      if (!replies) return;
      thread.setAttribute('data-yc-tree', '1');
      count += 1;

      const key = threadKey(thread);
      const collapsed = sessionStorage.getItem(`${STORAGE_PREFIX}${key}`) === '1';
      if (collapsed) thread.setAttribute('data-yc-collapsed', '1');

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'yc-fold';
      button.setAttribute('data-yc-fold', key);
      button.dataset.state = collapsed ? 'collapsed' : 'expanded';
      button.textContent = collapsed ? '展开回复' : '折叠回复';
      button.addEventListener('click', () => {
        const isCollapsed = thread.hasAttribute('data-yc-collapsed');
        if (isCollapsed) {
          thread.removeAttribute('data-yc-collapsed');
          sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, '0');
        } else {
          thread.setAttribute('data-yc-collapsed', '1');
          sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, '1');
        }
        button.dataset.state = isCollapsed ? 'expanded' : 'collapsed';
        button.textContent = isCollapsed ? '折叠回复' : '展开回复';
      });

      replies.prepend(button);
    }

    function scan(): void {
      if (destroyed) return;
      const root = pick('comments');
      if (!root) return;
      for (const thread of Array.from(root.querySelectorAll<HTMLElement>('ytd-comment-thread-renderer'))) {
        enhance(thread);
      }
    }

    return {
      init(ctx) {
        injectStyle(STYLE_ID, CSS);
        setHtmlFlag('data-yc-tree', '1');
        scan();
        offDom = observeDom(scan, { filter: (mutations) => mutations.some((m) => m.addedNodes.length > 0) });
        ctx.setNote('回复缩进 + 线程折叠');
      },
      destroy() {
        destroyed = true;
        offDom?.();
        setHtmlFlag('data-yc-tree', null);
        removeStyle(STYLE_ID);
        for (const el of Array.from(document.querySelectorAll('[data-yc-tree]'))) {
          el.removeAttribute('data-yc-tree');
          el.removeAttribute('data-yc-collapsed');
        }
        for (const el of Array.from(document.querySelectorAll('.yc-fold'))) el.remove();
      },
    };
  },
};

export default def;
