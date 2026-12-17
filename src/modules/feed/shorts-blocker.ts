import { injectStyle, removeStyle, setHtmlFlag } from '@/lib/dom';
import type { ModuleDef } from '../types';

const STYLE_ID = 'yc-shorts-style';

/**
 * Shorts 屏蔽：货架、搜索结果、侧栏入口三处同时处理。
 * 全部用 CSS 选择器完成，不删除 DOM，因此不影响 YouTube 自己的增量加载。
 */
const CSS = `
html[data-yc-shorts="1"] ytd-reel-shelf-renderer,
html[data-yc-shorts="1"] ytd-rich-shelf-renderer[is-shorts],
html[data-yc-shorts="1"] ytd-rich-item-renderer:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] ytd-video-renderer:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] ytd-grid-video-renderer:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] ytd-compact-video-renderer:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] grid-shelf-view-model:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] ytm-shorts-lockup-view-model,
html[data-yc-shorts="1"] ytd-guide-entry-renderer:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] ytd-mini-guide-entry-renderer:has(a[href^="/shorts"]),
html[data-yc-shorts="1"] ytd-rich-section-renderer:has(ytd-reel-shelf-renderer),
html[data-yc-shorts="1"] ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
html[data-yc-shorts="1"] ytd-rich-section-renderer:has(grid-shelf-view-model a[href^="/shorts"]) {
  display: none !important;
}
`;

const def: ModuleDef = {
  id: 'feed.shortsBlocker',
  label: 'Shorts 屏蔽',
  scope: 'feed',
  enabled: (settings) => settings.feed.blockShorts,
  create() {
    return {
      init(ctx) {
        injectStyle(STYLE_ID, CSS);
        setHtmlFlag('data-yc-shorts', '1');
        ctx.setNote('货架 / 搜索 / 侧栏入口已隐藏');
      },
      destroy() {
        setHtmlFlag('data-yc-shorts', null);
        removeStyle(STYLE_ID);
      },
    };
  },
};

export default def;
