import { injectStyle, removeStyle } from '@/lib/dom';
import { pick } from '@/lib/selectors';
import type { ModuleDef } from '../types';

const STYLE_ID = 'yc-widescreen-style';

/**
 * 宽屏增强：侧栏宽度可调 + 进入剧场模式后自动定位到评论区。
 * 只覆盖 YouTube 自己的 CSS 变量，不硬写布局，降低改版后的崩坏面。
 */
const def: ModuleDef = {
  id: 'player.widescreen',
  label: '宽屏增强',
  scope: 'player',
  pages: ['watch'],
  enabled: (settings) => settings.player.widescreen.enabled,
  create() {
    let observer: MutationObserver | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let wasTheater = false;
    let destroyed = false;

    return {
      init(ctx) {
        const { secondaryWidth, scrollToComments } = ctx.settings.player.widescreen;
        injectStyle(
          STYLE_ID,
          `ytd-watch-flexy { --ytd-watch-flexy-sidebar-width: ${secondaryWidth}px !important; }`,
        );

        const flexy = pick('watchFlexy') as HTMLElement | null;
        if (!flexy || !scrollToComments) return;

        wasTheater = flexy.hasAttribute('theater');
        observer = new MutationObserver(() => {
          const isTheater = flexy.hasAttribute('theater');
          if (isTheater === wasTheater) return;
          wasTheater = isTheater;
          if (!isTheater || destroyed) return;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            if (destroyed) return;
            const comments = pick('comments');
            comments?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 420);
        });
        observer.observe(flexy, { attributes: true, attributeFilter: ['theater'] });
      },
      destroy() {
        destroyed = true;
        observer?.disconnect();
        observer = null;
        if (timer) clearTimeout(timer);
        timer = null;
        removeStyle(STYLE_ID);
      },
    };
  },
};

export default def;
