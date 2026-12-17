import { call } from '@/lib/bridge';
import { clamp, type Settings } from '@/lib/settings';
import { showToast } from '@/lib/toast';

export interface PlayerState {
  rate: number;
  volume: number;
  muted: boolean;
  currentTime: number;
  duration: number;
  state: number;
  videoId?: string;
  drm?: boolean;
}

export async function readState(): Promise<PlayerState> {
  return call<PlayerState>('player.getState');
}

async function setRate(rate: number): Promise<number> {
  const result = await call<{ rate: number }>('player.setRate', { rate });
  const applied = Number(result?.rate ?? rate);
  showToast(`倍速 ${applied.toFixed(2)}x`, { duration: 1100 });
  return applied;
}

export async function speedStep(delta: number, settings: Settings): Promise<void> {
  const state = await readState();
  const { min, max } = settings.player.preciseSpeed;
  const next = clamp(Number(((state?.rate ?? 1) + delta).toFixed(2)), min, max);
  await setRate(next);
}

export async function speedReset(): Promise<void> {
  await setRate(1);
}

export async function screenshot(): Promise<void> {
  const result = await call<{ ok: boolean; message?: string; width?: number; height?: number }>(
    'player.screenshot',
  );
  if (result?.ok) {
    showToast(`已保存当前帧${result.width ? `（${result.width}×${result.height}）` : ''}`, { duration: 1800 });
  } else {
    showToast(`截图失败：${result?.message ?? '未知原因'}`, { tone: 'warn', duration: 3600 });
  }
}

export async function stepFrame(delta: 1 | -1): Promise<void> {
  const result = await call<{ time: number; duration: number }>('player.stepFrame', { delta });
  const time = Number(result?.time ?? 0);
  showToast(`${delta > 0 ? '下一帧' : '上一帧'} · ${time.toFixed(2)}s`, { duration: 1100 });
}

export async function toggleAmbient(settings: Settings): Promise<void> {
  const state = await call<{ enabled: boolean; attached?: boolean }>('ambient.get');
  // 已开启但光晕层被页面重建掉了，再次按快捷键应当"补挂"而不是关闭
  const next = !(state?.enabled && state?.attached !== false);
  const config = settings.player.ambientLight;
  await call('ambient.set', {
    enabled: next,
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
    scope: config.scope,
  });
  showToast(next ? '环境光已开启' : '环境光已关闭', { duration: 1300 });
}
