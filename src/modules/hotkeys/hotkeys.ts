import { toggleAmbient, screenshot, speedReset, speedStep, stepFrame } from '@/lib/actions';
import { isEditableTarget } from '@/lib/dom';
import { openOptions } from '@/lib/messaging';
import type { HotkeyAction, Settings } from '@/lib/settings';
import { matchesCombo } from '@/lib/shortcuts';
import { showToast } from '@/lib/toast';
import type { ModuleDef } from '../types';

type ActionRunner = (settings: Settings) => Promise<void> | void;

const RUNNERS: Record<HotkeyAction, ActionRunner> = {
  speedUp: (settings) => speedStep(settings.player.preciseSpeed.step, settings),
  speedDown: (settings) => speedStep(-settings.player.preciseSpeed.step, settings),
  speedReset: () => speedReset(),
  screenshot: () => screenshot(),
  prevFrame: () => stepFrame(-1),
  nextFrame: () => stepFrame(1),
  toggleAmbient: (settings) => toggleAmbient(settings),
  openSettings: () => openOptions('general'),
};

/**
 * 快捷键（F6-1）：页面内 keydown 监听，物理键位匹配，输入框内不触发。
 * 冲突检测在设置页完成（F6-2），这里只负责执行。
 */
const def: ModuleDef = {
  id: 'hotkeys',
  label: '快捷键',
  scope: 'hotkeys',
  enabled: (settings) => settings.hotkeys.enabled,
  create() {
    let off: (() => void) | null = null;

    return {
      init(ctx) {
        const entries = (Object.entries(ctx.settings.hotkeys.bindings) as Array<[HotkeyAction, string]>).filter(
          ([, binding]) => Boolean(binding),
        );

        const onKeyDown = (event: KeyboardEvent) => {
          if (event.repeat) return;
          if (isEditableTarget(event.target)) return;
          for (const [action, binding] of entries) {
            if (!matchesCombo(event, binding)) continue;
            event.preventDefault();
            event.stopPropagation();
            void Promise.resolve(RUNNERS[action](ctx.settings)).catch((error: Error) => {
              showToast(`${action} 执行失败：${error.message}`, { tone: 'error', duration: 3200 });
            });
            return;
          }
        };

        document.addEventListener('keydown', onKeyDown, true);
        off = () => document.removeEventListener('keydown', onKeyDown, true);
        ctx.setNote(`${entries.length} 组绑定生效`);
      },
      destroy() {
        off?.();
        off = null;
      },
    };
  },
};

export default def;
