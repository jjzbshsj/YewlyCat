import { call, onBridgeEvent, waitReady } from '@/lib/bridge';
import { showToast } from '@/lib/toast';
import type { ModuleDef } from '../types';

/**
 * 音量均衡：在 MAIN world 接管 video -> MediaElementSource -> GainNode -> destination，
 * 用 AnalyserNode 实时估算 RMS，向目标响度缓慢靠拢。
 * 若跨域/DRM 导致音频链路不可用，桥会自动恢复直连并上报，这里负责提示与降级。
 */
const def: ModuleDef = {
  id: 'player.volumeLeveling',
  label: '音量均衡',
  scope: 'player',
  pages: ['watch'],
  enabled: (settings) => settings.player.volumeLeveling.enabled,
  create() {
    let active = false;
    let offEvent: (() => void) | null = null;

    return {
      async init(ctx) {
        const config = ctx.settings.player.volumeLeveling;
        const ready = await waitReady(4000);
        if (!ready) {
          ctx.setNote('播放器桥未就绪，跳过');
          return;
        }

        offEvent = onBridgeEvent((event) => {
          if (event.type !== 'audio-error') return;
          active = false;
          const reason = String(event.payload?.reason ?? '音频链路不可用');
          ctx.setNote(reason);
          showToast(`音量均衡已关闭：${reason}`, { tone: 'warn', duration: 4200 });
        });

        try {
          const result = await call<{ ok: boolean; reason?: string; mode?: string }>('audio.enable', {
            targetDb: config.targetDb,
            strength: config.strength,
          });
          if (!result?.ok) {
            ctx.setNote(result?.reason ?? '音频链路不可接管');
            showToast(`音量均衡不可用：${result?.reason ?? '未知原因'}`, { tone: 'warn', duration: 4000 });
            return;
          }
          active = true;
          ctx.setNote('已接管音频链路（实验性）');
        } catch (error) {
          ctx.setNote(`启动失败：${(error as Error).message}`);
          showToast(`音量均衡启动失败：${(error as Error).message}`, { tone: 'error', duration: 4000 });
        }
      },
      destroy() {
        offEvent?.();
        if (!active) return;
        void call('audio.disable').catch(() => undefined);
        active = false;
      },
    };
  },
};

export default def;
