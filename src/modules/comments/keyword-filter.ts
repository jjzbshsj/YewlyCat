import { injectStyle, observeDom, removeStyle, setHtmlFlag } from '@/lib/dom';
import { pick } from '@/lib/selectors';
import type { ModuleContext, ModuleDef } from '../types';

const STYLE_ID = 'yc-comment-filter-style';

const CSS = `
html[data-yc-cf="1"] ytd-comment-renderer[data-yc-comment-hidden="1"] #content-text,
html[data-yc-cf="1"] ytd-comment-renderer[data-yc-comment-hidden="1"] #description {
  display: none !important;
}
html[data-yc-cf="1"] ytd-comment-renderer[data-yc-comment-hidden="1"]:not([data-yc-revealed="1"]) #header::after {
  content: "· 已被关键词过滤（点击显示）";
  color: var(--yt-spec-text-secondary, #aaaaaa);
  font-size: 12px;
  margin-left: 6px;
}
`;

function buildMatcher(rules: string[], useRegex: boolean): ((text: string) => boolean) | null {
  const cleaned = rules.map((rule) => rule.trim()).filter(Boolean);
  if (cleaned.length === 0) return null;
  if (useRegex) {
    const regexes: RegExp[] = [];
    for (const rule of cleaned) {
      try {
        regexes.push(new RegExp(rule, 'i'));
      } catch {
        /* 非法正则忽略 */
      }
    }
    if (regexes.length === 0) return null;
    return (text) => regexes.some((re) => re.test(text));
  }
  const lowered = cleaned.map((rule) => rule.toLowerCase());
  return (text) => {
    const value = text.toLowerCase();
    return lowered.some((rule) => value.includes(rule));
  };
}

/**
 * 评论关键词过滤（F3-3）：命中后折叠正文并留可点击提示，一键恢复，不删除 DOM。
 */
const def: ModuleDef = {
  id: 'comments.keywordFilter',
  label: '评论关键词过滤',
  scope: 'comments',
  enabled: (settings) => settings.comments.keywordFilter.enabled && settings.comments.keywordFilter.keywords.length > 0,
  create() {
    let offDom: (() => void) | null = null;
    let offClick: (() => void) | null = null;
    let destroyed = false;
    let hits = 0;

    function scan(ctx: ModuleContext): void {
      if (destroyed) return;
      const root = pick('comments');
      if (!root) return;
      const matcher = buildMatcher(
        ctx.settings.comments.keywordFilter.keywords,
        ctx.settings.comments.keywordFilter.useRegex,
      );
      if (!matcher) return;

      for (const comment of Array.from(root.querySelectorAll<HTMLElement>('ytd-comment-renderer'))) {
        if (comment.hasAttribute('data-yc-comment-scanned')) continue;
        comment.setAttribute('data-yc-comment-scanned', '1');
        const text = comment.querySelector('#content-text')?.textContent ?? '';
        if (text && matcher(text)) {
          comment.setAttribute('data-yc-comment-hidden', '1');
          hits += 1;
        }
      }
      ctx.setNote(hits > 0 ? `已过滤 ${hits} 条评论` : '运行中');
    }

    return {
      init(ctx) {
        injectStyle(STYLE_ID, CSS);
        setHtmlFlag('data-yc-cf', '1');
        scan(ctx);

        const onClick = (event: MouseEvent) => {
          const target = event.target as HTMLElement | null;
          const comment = target?.closest<HTMLElement>('ytd-comment-renderer[data-yc-comment-hidden="1"]');
          if (!comment) return;
          if (comment.hasAttribute('data-yc-revealed')) return;
          comment.setAttribute('data-yc-revealed', '1');
        };
        document.addEventListener('click', onClick, true);
        offClick = () => document.removeEventListener('click', onClick, true);

        offDom = observeDom(() => scan(ctx), {
          filter: (mutations) => mutations.some((m) => m.addedNodes.length > 0),
        });
      },
      destroy() {
        destroyed = true;
        offDom?.();
        offClick?.();
        setHtmlFlag('data-yc-cf', null);
        removeStyle(STYLE_ID);
        for (const el of Array.from(document.querySelectorAll('[data-yc-comment-hidden]'))) {
          el.removeAttribute('data-yc-comment-hidden');
          el.removeAttribute('data-yc-revealed');
        }
        for (const el of Array.from(document.querySelectorAll('[data-yc-comment-scanned]'))) {
          el.removeAttribute('data-yc-comment-scanned');
        }
      },
    };
  },
};

export default def;
