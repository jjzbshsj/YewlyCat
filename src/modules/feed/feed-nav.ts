import { onLeave } from '@/lib/navigate';
import type { ModuleDef } from '../types';

const PREFIX = 'yc:scroll:';

function keyFor(pathname: string): string {
  return `${PREFIX}${pathname}`;
}

/**
 * 推荐流回退（F2-4）的可见收益部分：YouTube 的 SPA 返回时不会恢复滚动位置，
 * 这里按路径记录/还原滚动偏移，配合浏览器原生 Alt+←/→ 即可回到原来的位置。
 */
const def: ModuleDef = {
  id: 'feed.feedNav',
  label: '推荐流位置还原',
  scope: 'feed',
  enabled: (settings) => settings.feed.feedNav.enabled,
  create() {
    let offLeave: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    return {
      init() {
        const pathname = location.pathname;
        const saved = sessionStorage.getItem(keyFor(pathname));
        if (saved) {
          const top = Number(saved);
          if (Number.isFinite(top) && top > 0) {
            timer = setTimeout(() => {
              window.scrollTo({ top, behavior: 'auto' });
            }, 700);
          }
        }

        offLeave = onLeave(() => {
          if (window.scrollY > 200) {
            sessionStorage.setItem(keyFor(pathname), String(Math.round(window.scrollY)));
          }
        });
      },
      destroy() {
        offLeave?.();
        if (timer) clearTimeout(timer);
      },
    };
  },
};

export default def;
