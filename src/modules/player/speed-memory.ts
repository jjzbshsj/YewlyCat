import { call, onBridgeEvent, waitReady } from '@/lib/bridge';
import { clamp } from '@/lib/settings';
import { updateSettings } from '@/lib/storage';
import { showToast } from '@/lib/toast';
import type { ModuleDef, ModuleContext } from '../types';

/** 频道标识：优先使用稳定 id，退化为 handle 路径 */
function readChannelKey(): string | null {
  const anchor = document.querySelector<HTMLAnchorElement>(
    'ytd-video-owner-renderer #channel-name a, ytd-watch-metadata #owner a, #owner #channel-name a',
  );
  const href = anchor?.getAttribute('href');
  if (!href) return null;
  return href.split('?')[0] || null;
}

const def: ModuleDef = {
  id: 'player.speedMemory',
  label: '倍速记忆',
  scope: 'player',
  pages: ['watch'],
  enabled: (settings) => settings.player.speedMemory.enabled,
  create() {
    let offEvent: (() => void) | null = null;
    let destroyed = false;
    let retries = 0;
    let settleUntil = 0;
    let targetRate = 1;
    let channelKey: string | null = null;

    async function applyRate(rate: number): Promise<void> {
      try {
        const result = await call<{ rate: number }>('player.setRate', { rate });
        if (result && Number.isFinite(result.rate) && Math.abs(result.rate - rate) > 0.01) {
          showToast(`倍速设置被页面拒绝（当前 ${result.rate}x）`, { tone: 'warn' });
        }
      } catch (error) {
        showToast(`倍速应用失败：${(error as Error).message}`, { tone: 'error' });
      }
    }

    async function persist(rate: number, ctx: ModuleContext): Promise<void> {
      const key = ctx.settings.player.speedMemory.perChannel ? channelKey ?? readChannelKey() : null;
      await updateSettings((draft) => {
        draft.player.speedMemory.lastSpeed = Number(rate.toFixed(2));
        if (key && draft.player.speedMemory.perChannel) {
          draft.player.speedMemory.channelSpeeds[key] = Number(rate.toFixed(2));
        }
      });
    }

    /** 频道 key 优先取播放器数据里的稳定 channelId，DOM 只作兜底 */
    async function resolveChannelKey(): Promise<string | null> {
      try {
        const state = await call<{ channelId?: string }>('player.getState', {}, 1500);
        if (state?.channelId) return `/channel/${state.channelId}`;
      } catch {
        /* 回退到 DOM */
      }
      return readChannelKey();
    }

    return {
      async init(ctx) {
        const config = ctx.settings.player.speedMemory;
        const ready = await waitReady(4000);
        if (!ready) {
          ctx.setNote('播放器桥未就绪，跳过');
          return;
        }

        channelKey = config.perChannel ? await resolveChannelKey() : null;
        if (destroyed) return;
        const remembered = channelKey ? config.channelSpeeds[channelKey] : undefined;
        const candidate = remembered ?? config.lastSpeed ?? config.defaultSpeed;
        const { min, max } = ctx.settings.player.preciseSpeed;
        targetRate = clamp(candidate, min, max);

        await applyRate(targetRate);
        settleUntil = Date.now() + 2600;

        offEvent = onBridgeEvent((event) => {
          if (destroyed || event.type !== 'rate') return;
          const rate = Number(event.payload?.rate);
          if (!Number.isFinite(rate) || rate < 0.2 || rate > 4) return;
          if (Math.abs(rate - targetRate) < 0.005) return;

          // 刚初始化时的差异通常是 YouTube 自己把倍速重置了：重试，不写入记忆
          if (Date.now() < settleUntil) {
            if (retries < 3) {
              retries += 1;
              void applyRate(targetRate);
            }
            return;
          }

          targetRate = rate;
          void persist(rate, ctx);
          ctx.setNote(`已记住 ${rate.toFixed(2)}x`);
        });
      },
      destroy() {
        destroyed = true;
        offEvent?.();
        offEvent = null;
      },
    };
  },
};

export default def;
