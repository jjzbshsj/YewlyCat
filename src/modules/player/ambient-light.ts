import { call, waitReady } from '@/lib/bridge';
import type { AmbientEngineOptions, AmbientPreset, AmbientScope } from '@/lib/ambient/types';
import { getSettings } from '@/lib/storage';
import type { ModuleDef, ModuleContext } from '../types';

const MAX_ATTEMPTS = 6;
const ATTEMPT_INTERVAL = 800;
const WATCHDOG_INTERVAL = 4000;

const PRESET_LABEL: Record<AmbientPreset, string> = {
  soft: '柔和',
  cinema: '影院',
  vivid: '炫彩',
};

const SCOPE_LABEL: Record<AmbientScope, string> = {
  page: '仅普通页面',
  all: '整页 + 全屏',
  letterbox: '仅全屏黑边',
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

function toOptions(config: {
  strength: number;
  spread: number;
  smoothing: number;
  blur: number;
  saturation: number;
  fps: number;
  diffusion: 'gaussian' | 'poisson';
  diffusionQuality: 'ultra-low' | 'low' | 'medium' | 'high' | 'ultra-high';
  diffusionDecay: number;
  diffusionIterations: number;
  diffusionFeather: number;
}): Omit<AmbientEngineOptions, 'enabled'> {
  return {
    strength: config.strength,
    spread: config.spread,
    smoothing: config.smoothing,
    blur: config.blur,
    saturation: config.saturation,
    fps: config.fps,
    diffusion: config.diffusion,
    diffusionQuality: config.diffusionQuality,
    diffusionDecay: config.diffusionDecay,
    diffusionIterations: config.diffusionIterations,
    diffusionFeather: config.diffusionFeather,
  };
}

/**
 * 视频环境光：由 MAIN world 在页面底层铺一块跟随视频画面变化的整页光晕画布
 * （高斯模糊 / 泊松扩散两种算法，算法对齐 BewlyCat）。
 * 这里负责下发配置、播放器未就绪时重试、以及播放器被重建后自动补挂。
 */
const def: ModuleDef = {
  id: 'player.ambientLight',
  label: '视频环境光',
  scope: 'player',
  enabled: (settings) => settings.player.ambientLight.enabled,
  create() {
    let active = false;
    let destroyed = false;
    let lastError = '';
    let watchdog: ReturnType<typeof setInterval> | null = null;

    async function start(ctx: ModuleContext): Promise<boolean> {
      const config = ctx.settings.player.ambientLight;
      try {
        const result = await call<{ ok: boolean; mode?: string }>('ambient.set', {
          enabled: true,
          ...toOptions(config),
          scope: config.scope,
        });
        if (!result?.ok) {
          lastError = '桥返回失败';
          return false;
        }
        active = true;
        const algorithm = config.diffusion === 'poisson' ? '泊松扩散' : '高斯模糊';
        ctx.setNote(
          `已开启：${SCOPE_LABEL[config.scope]} · ${PRESET_LABEL[config.preset]}（${algorithm} · ${config.fps} 帧）`,
        );
        return true;
      } catch (error) {
        lastError = (error as Error).message;
        return false;
      }
    }

    return {
      async init(ctx) {
        const config = ctx.settings.player.ambientLight;
        if (config.strength <= 0) {
          ctx.setNote('光晕强度为 0，相当于关闭');
          return;
        }
        const ready = await waitReady(4000);
        if (!ready) {
          ctx.setNote('播放器桥未就绪，跳过');
          return;
        }

        // 播放器 / video 有时要晚几百毫秒才出现，重试而不是一次失败就放弃
        for (let attempt = 0; attempt < MAX_ATTEMPTS && !destroyed && !active; attempt += 1) {
          if (await start(ctx)) break;
          if (attempt < MAX_ATTEMPTS - 1) await sleep(ATTEMPT_INTERVAL);
        }

        if (!active) {
          ctx.setNote(`环境光启动失败：${lastError || '播放器尚未就绪'}`);
          return;
        }

        // YouTube 重建播放器 / 页面局部刷新时，宿主层会一起消失，轮询补挂
        watchdog = setInterval(() => {
          if (destroyed || !active) return;
          const attached = document.getElementById('yc-ambient-host');
          if (attached) return;
          void start(ctx);
        }, WATCHDOG_INTERVAL);
      },
      destroy() {
        destroyed = true;
        if (watchdog) {
          clearInterval(watchdog);
          watchdog = null;
        }
        if (!active) return;
        active = false;
        // 页面重初始化 / SPA 导航也会走到 destroy：先确认最新配置里功能是否仍开启，
        // 只有真正关闭时才停用引擎，避免每次重建模块都把环境光拆掉造成页面闪白。
        void getSettings()
          .then((latest) => {
            const stillEnabled = latest.modules.player && latest.player.ambientLight.enabled;
            if (!stillEnabled) void call('ambient.set', { enabled: false }).catch(() => undefined);
          })
          .catch(() => {
            void call('ambient.set', { enabled: false }).catch(() => undefined);
          });
      },
    };
  },
};

export default def;
