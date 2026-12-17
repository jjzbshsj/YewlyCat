import { injectStyle, removeStyle, setHtmlFlag } from '@/lib/dom';
import type { ModuleDef } from '../types';

const STYLE_ID = 'yc-theme-style';

/**
 * 界面增强（F5-1 / F5-2 / F5-3）：
 * 覆盖 YouTube 自己的 CSS 变量与少量稳定选择器，不重构布局。
 */
const def: ModuleDef = {
  id: 'theme.ui',
  label: '界面与主题',
  scope: 'theme',
  enabled: (settings) =>
    settings.theme.mode !== 'auto' ||
    Boolean(settings.theme.accent) ||
    settings.theme.density > 0 ||
    settings.theme.hideSidebar ||
    settings.theme.hideComments ||
    settings.theme.hideLive ||
    settings.theme.hideShortsEntry,
  create() {
    const flags: string[] = [];
    let observer: MutationObserver | null = null;
    let originalDark: boolean | null = null;
    let originalColorScheme = '';
    let applying = false;
    let mode: 'auto' | 'light' | 'dark' = 'auto';

    /** 强制 YouTube 的 html[dark] 属性；YouTube 自己改回时由 observer 再压一次 */
    function applyTheme(): void {
      if (mode === 'auto') return;
      const root = document.documentElement;
      const wantDark = mode === 'dark';
      if (root.hasAttribute('dark') !== wantDark) {
        applying = true;
        if (wantDark) root.setAttribute('dark', '');
        else root.removeAttribute('dark');
        applying = false;
      }
      const scheme = wantDark ? 'dark' : 'light';
      if (root.style.colorScheme !== scheme) root.style.colorScheme = scheme;
    }

    return {
      init(ctx) {
        const { mode: themeMode, accent, density, hideSidebar, hideComments, hideLive, hideShortsEntry } =
          ctx.settings.theme;
        mode = themeMode;

        if (mode !== 'auto') {
          const root = document.documentElement;
          originalDark = root.hasAttribute('dark');
          originalColorScheme = root.style.colorScheme;
          applyTheme();
          observer = new MutationObserver(() => {
            if (applying) return;
            applyTheme();
          });
          observer.observe(root, { attributes: true, attributeFilter: ['dark'] });
        }

        const parts: string[] = [];

        if (accent) {
          parts.push(`
html[data-yc-accent="1"] {
  --yt-spec-static-brand-red: ${accent};
  --yt-spec-brand-button-background: ${accent};
  --yt-spec-call-to-action: ${accent};
}
html[data-yc-accent="1"] .ytp-play-progress { background: ${accent} !important; }
html[data-yc-accent="1"] ytd-thumbnail-overlay-resume-playback-renderer #progress { background: ${accent}; }
          `);
          setHtmlFlag('data-yc-accent', '1');
          flags.push('data-yc-accent');
        }

        if (density > 0) {
          parts.push(`
html[data-yc-density="${density}"] ytd-rich-grid-renderer {
  --ytd-rich-grid-items-per-row: ${density} !important;
}
          `);
          setHtmlFlag('data-yc-density', String(density));
          flags.push('data-yc-density');
        }

        if (hideSidebar) {
          parts.push(`
html[data-yc-hide-sidebar="1"] #guide,
html[data-yc-hide-sidebar="1"] ytd-mini-guide-renderer { display: none !important; }
html[data-yc-hide-sidebar="1"] ytd-app { --ytd-app-content-left-padding: 0px !important; }
          `);
          setHtmlFlag('data-yc-hide-sidebar', '1');
          flags.push('data-yc-hide-sidebar');
        }

        if (hideComments) {
          parts.push(`
html[data-yc-hide-comments="1"] ytd-watch-flexy #comments { display: none !important; }
          `);
          setHtmlFlag('data-yc-hide-comments', '1');
          flags.push('data-yc-hide-comments');
        }

        if (hideLive) {
          parts.push(`
html[data-yc-hide-live="1"] ytd-rich-item-renderer:has([overlay-style="LIVE"]),
html[data-yc-hide-live="1"] ytd-video-renderer:has([overlay-style="LIVE"]),
html[data-yc-hide-live="1"] ytd-rich-item-renderer:has(.badge-style-type-live-now) { display: none !important; }
          `);
          setHtmlFlag('data-yc-hide-live', '1');
          flags.push('data-yc-hide-live');
        }

        if (hideShortsEntry) {
          parts.push(`
html[data-yc-hide-shorts-entry="1"] ytd-guide-entry-renderer:has(a[href^="/shorts"]),
html[data-yc-hide-shorts-entry="1"] ytd-mini-guide-entry-renderer:has(a[href^="/shorts"]) { display: none !important; }
          `);
          setHtmlFlag('data-yc-hide-shorts-entry', '1');
          flags.push('data-yc-hide-shorts-entry');
        }

        injectStyle(STYLE_ID, parts.join('\n'));
      },
      destroy() {
        observer?.disconnect();
        observer = null;
        if (mode !== 'auto' && originalDark !== null) {
          const root = document.documentElement;
          if (originalDark) root.setAttribute('dark', '');
          else root.removeAttribute('dark');
          root.style.colorScheme = originalColorScheme;
          originalDark = null;
        }
        for (const flag of flags) setHtmlFlag(flag, null);
        flags.length = 0;
        removeStyle(STYLE_ID);
      },
    };
  },
};

export default def;
