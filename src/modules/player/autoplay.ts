import { waitFor } from '@/lib/dom';
import type { ModuleDef } from '../types';

const BUTTON_SELECTOR = '.ytp-autonav-toggle-button';

/**
 * 连播控制（F1-4 ①）：把播放器自动连播关掉。
 * 用 YouTube 自己的按钮而不是内部状态，避免依赖播放器私有 API。
 */
const def: ModuleDef = {
  id: 'player.autoplay',
  label: '关闭自动连播',
  scope: 'player',
  pages: ['watch'],
  enabled: (settings) => settings.player.playlist.disableAutoplay,
  create() {
    let destroyed = false;
    let retry = 0;

    async function forceOff(): Promise<void> {
      if (destroyed) return;
      const button = (await waitFor<HTMLElement>(BUTTON_SELECTOR, { timeout: 1500 })) ?? null;
      if (!button) {
        if (retry < 6 && !destroyed) {
          retry += 1;
          setTimeout(() => void forceOff(), 800);
        }
        return;
      }
      if (button.getAttribute('aria-checked') === 'true') {
        button.click();
      }
    }

    return {
      init() {
        void forceOff();
      },
      destroy() {
        destroyed = true;
      },
    };
  },
};

export default def;
