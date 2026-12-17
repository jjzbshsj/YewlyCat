import { injectStyle, observeDom, removeStyle } from '@/lib/dom';
import { pick } from '@/lib/selectors';
import type { ModuleContext, ModuleDef } from '../types';

const STYLE_ID = 'yc-pagination-style';

const CSS = `
.yc-loadmore {
  display: block;
  width: calc(100% - 24px);
  margin: 14px 12px 4px;
  padding: 10px 12px;
  border-radius: 999px;
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(255,255,255,0.16));
  background: transparent;
  color: var(--yt-spec-text-primary, #f1f1f1);
  font-size: 13px;
  cursor: pointer;
}
.yc-loadmore:hover { background: var(--yt-spec-10-percent-layer, rgba(255,255,255,0.08)); }
`;

/**
 * 评论分页（F3-2）：按 pageSize 控制顶层线程的可见数量，用按钮替代无限滚动。
 * 不发起任何请求，只操作已有 DOM 的可见性。
 */
const def: ModuleDef = {
  id: 'comments.pagination',
  label: '评论分页',
  scope: 'comments',
  enabled: (settings) => settings.comments.pagination.enabled,
  create() {
    let page = 1;
    let offDom: (() => void) | null = null;
    let destroyed = false;
    let lastSignature = '';
    const touched = new Set<HTMLElement>();

    function apply(ctx: ModuleContext): void {
      if (destroyed) return;
      const root = pick('comments');
      if (!root) return;
      const size = ctx.settings.comments.pagination.pageSize;
      const threads = Array.from(root.querySelectorAll<HTMLElement>('ytd-comment-thread-renderer'));
      if (threads.length === 0) return;

      // 与上次完全一致时直接返回，避免"插入按钮 -> 触发 observer -> 再插入"的自激循环
      const signature = `${page}:${size}:${threads.length}`;
      if (signature === lastSignature && document.getElementById('yc-loadmore')) return;
      lastSignature = signature;

      const limit = page * size;
      threads.forEach((thread, index) => {
        if (index >= limit) {
          thread.setAttribute('data-yc-hidden', '1');
          touched.add(thread);
        } else if (thread.getAttribute('data-yc-hidden') === '1') {
          thread.removeAttribute('data-yc-hidden');
          touched.delete(thread);
        }
      });

      document.getElementById('yc-loadmore')?.remove();
      if (threads.length > limit) {
        const button = document.createElement('button');
        button.id = 'yc-loadmore';
        button.type = 'button';
        button.className = 'yc-loadmore';
        button.textContent = `加载更多评论（已显示 ${limit} / ${threads.length}）`;
        button.addEventListener('click', () => {
          page += 1;
          apply(ctx);
        });
        (root.querySelector('#contents') ?? root).appendChild(button);
      }
      ctx.setNote(`第 ${page} 页 · 每页 ${size} 条`);
    }

    return {
      init(ctx) {
        injectStyle(STYLE_ID, CSS);
        apply(ctx);
        offDom = observeDom(() => apply(ctx), {
          filter: (mutations) => mutations.some((m) => m.addedNodes.length > 0),
        });
      },
      destroy() {
        destroyed = true;
        offDom?.();
        removeStyle(STYLE_ID);
        document.getElementById('yc-loadmore')?.remove();
        for (const el of touched) el.removeAttribute('data-yc-hidden');
        touched.clear();
      },
    };
  },
};

export default def;
