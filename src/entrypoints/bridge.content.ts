/**
 * MAIN world 桥：唯一能调用 YouTube 播放器页面级 JS API 的地方。
 * 通过 window.postMessage + 请求 id 与 isolated world 的 content script 通信。
 * 注意：MAIN world 没有 chrome.* API，任何持久化都必须回到 isolated 侧。
 */

import { AmbientEngine } from '@/lib/ambient/engine';
import type {
  AmbientDiffusionQuality,
  AmbientDisplayMode,
  AmbientEngineOptions,
  AmbientScope,
} from '@/lib/ambient/types';

const NS = 'yewlycat';
const FRAME_STEP = 1 / 30;

type Params = Record<string, any>;
type Handler = (params: Params) => unknown | Promise<unknown>;

interface PlayerLike {
  getVideoData?: () => { video_id?: string; title?: string; author?: string };
  getPlaybackRate?: () => number;
  setPlaybackRate?: (rate: number) => void;
  getVolume?: () => number;
  setVolume?: (volume: number) => void;
  isMuted?: () => boolean;
  mute?: () => void;
  unMute?: () => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
}

function post(payload: Record<string, unknown>): void {
  window.postMessage({ __yc: NS, ...payload }, '*');
}

function event(type: string, payload?: Record<string, unknown>): void {
  post({ type: 'event', event: { type, payload } });
}

function player(): PlayerLike | null {
  return (document.getElementById('movie_player') as unknown as PlayerLike | null) ?? null;
}

function videoEl(): HTMLVideoElement | null {
  return (
    document.querySelector<HTMLVideoElement>('#movie_player video.video-stream') ??
    document.querySelector<HTMLVideoElement>('video.html5-main-video') ??
    document.querySelector<HTMLVideoElement>('video')
  );
}

function videoId(): string {
  const p = player();
  const id = p?.getVideoData?.().video_id;
  if (id) return id;
  const url = new URL(location.href);
  return url.searchParams.get('v') ?? url.pathname.split('/')[2] ?? 'unknown';
}

function isDrm(v: HTMLVideoElement | null): boolean {
  return Boolean(v && (v as HTMLVideoElement & { mediaKeys?: MediaKeys | null }).mediaKeys);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/* ------------------------------------------------------------------ */
/* 播放器基础控制                                                      */
/* ------------------------------------------------------------------ */

const handlers: Record<string, Handler> = {
  'player.getState': () => {
    const p = player();
    const v = videoEl();
    const data = p?.getVideoData?.() ?? {};
    const details = (window as unknown as { ytInitialPlayerResponse?: { videoDetails?: { channelId?: string } } })
      .ytInitialPlayerResponse?.videoDetails;
    return {
      rate: Number(p?.getPlaybackRate?.() ?? v?.playbackRate ?? 1),
      volume: Number(p?.getVolume?.() ?? (v ? Math.round(v.volume * 100) : 100)),
      muted: Boolean(p?.isMuted?.() ?? v?.muted ?? false),
      currentTime: Number(v?.currentTime ?? p?.getCurrentTime?.() ?? 0),
      duration: Number(v?.duration ?? p?.getDuration?.() ?? 0),
      state: Number(p?.getPlayerState?.() ?? -1),
      videoId: data.video_id ?? videoId(),
      title: data.title,
      author: data.author,
      channelId: details?.channelId,
      drm: isDrm(v),
    };
  },

  'player.setRate': ({ rate }) => {
    const value = clamp(Number(rate), 0.25, 4);
    const p = player();
    const v = videoEl();
    p?.setPlaybackRate?.(value);
    if (v) v.playbackRate = value;
    return { rate: Number(p?.getPlaybackRate?.() ?? v?.playbackRate ?? value) };
  },

  'player.seekTo': ({ seconds }) => {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value < 0) throw new Error('时间参数无效');
    const p = player();
    const v = videoEl();
    if (p?.seekTo) p.seekTo(value, true);
    else if (v) v.currentTime = value;
    return { time: Number(v?.currentTime ?? value) };
  },

  'player.stepFrame': ({ delta }) => {
    const v = videoEl();
    if (!v) throw new Error('未找到 video 元素');
    v.pause();
    const target = v.currentTime + (Number(delta) >= 0 ? FRAME_STEP : -FRAME_STEP);
    v.currentTime = Math.max(0, Math.min(v.duration || target, target));
    return { time: v.currentTime, duration: v.duration };
  },

  'player.screenshot': () => {
    const v = videoEl();
    if (!v) throw new Error('未找到 video 元素');
    const width = v.videoWidth || 1280;
    const height = v.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建 2D 画布');
    try {
      ctx.drawImage(v, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/png');
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `yewlycat-${videoId()}-${Math.round(v.currentTime * 1000)}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return { ok: true, width, height };
    } catch (error) {
      return { ok: false, message: `画布被污染或受 DRM 保护：${(error as Error).message}` };
    }
  },

  'player.play': () => {
    player()?.playVideo?.();
    return { ok: true };
  },

  'player.pause': () => {
    player()?.pauseVideo?.();
    return { ok: true };
  },
};

/* ------------------------------------------------------------------ */
/* 环境光（整页画布 + 高斯模糊 / 泊松扩散，算法对齐 BewlyCat）              */
/* ------------------------------------------------------------------ */

interface AmbientState {
  engine: AmbientEngine;
  scope: AmbientScope;
  videoTimer: number;
  modeTimer: number;
  cleanups: Array<() => void>;
}

let ambient: AmbientState | null = null;
/** 延迟停用定时器：页面重初始化时 destroy → init 会连续发 disable/enable，短时间内恢复则不拆引擎 */
let ambientStopTimer = 0;
const AMBIENT_VIDEO_POLL = 400;
const AMBIENT_MODE_POLL = 300;
const AMBIENT_STOP_DELAY = 300;
const AMBIENT_QUALITIES: AmbientDiffusionQuality[] = [
  'ultra-low',
  'low',
  'medium',
  'high',
  'ultra-high',
];

/**
 * 播放器里可能同时存在多个 video（预加载、广告、清晰度切换），
 * 只挑"正在显示且已有画面"的那个，避免取到暂停在某一秒的旧元素。
 */
function pickAmbientVideo(): HTMLVideoElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLVideoElement>('#movie_player video, video.html5-main-video'),
  );
  let best: HTMLVideoElement | null = null;
  let bestScore = -1;
  for (const v of candidates) {
    if (!v.videoWidth || v.readyState < 2) continue;
    const rect = v.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) continue;
    const mainBonus = v.classList.contains('html5-main-video') ? 1e9 : 0;
    const score = rect.width * rect.height + mainBonus;
    if (score > bestScore) {
      best = v;
      bestScore = score;
    }
  }
  return best;
}

function inAmbientFullscreen(): boolean {
  return Boolean(
    document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
      document.querySelector('#movie_player.ytp-fullscreen'),
  );
}

/** 与 BewlyCat 相同的范围语义：page 仅普通页面 / all 整页 + 全屏 / letterbox 仅全屏黑边 */
function resolveAmbientMode(scope: AmbientScope): AmbientDisplayMode {
  if (location.pathname !== '/watch') return 'off';
  const fullscreen = inAmbientFullscreen();
  if (!fullscreen && document.querySelector('#movie_player.ytp-miniplayer, ytd-miniplayer[active]')) {
    return 'off';
  }
  if (scope === 'letterbox') return 'fullscreen';
  if (fullscreen) return scope === 'all' ? 'fullscreen' : 'off';
  return document.querySelector('ytd-watch-flexy[theater]') ? 'theater' : 'normal';
}

function stopAmbient(): void {
  if (ambientStopTimer) {
    clearTimeout(ambientStopTimer);
    ambientStopTimer = 0;
  }
  if (!ambient) return;
  const current = ambient;
  clearInterval(current.videoTimer);
  clearInterval(current.modeTimer);
  for (const off of current.cleanups) off();
  current.engine.destroy();
  ambient = null;
}

/** 延后停用：如果只是模块重初始化，紧接着的启用会复用现有引擎，避免页面闪白 */
function scheduleStopAmbient(): void {
  if (ambientStopTimer) clearTimeout(ambientStopTimer);
  ambientStopTimer = window.setTimeout(() => {
    ambientStopTimer = 0;
    stopAmbient();
  }, AMBIENT_STOP_DELAY);
}

function startAmbient(
  config: AmbientEngineOptions,
  scope: AmbientScope,
): { ok: boolean; mode: string } {
  if (ambientStopTimer) {
    clearTimeout(ambientStopTimer);
    ambientStopTimer = 0;
  }
  const mode = config.diffusion === 'poisson' ? 'poisson' : 'gaussian';

  // 已有引擎（导航重初始化 / 修改配置）时原地更新，不拆宿主、不移除页面透明化，画面无缝衔接
  if (ambient) {
    ambient.scope = scope;
    ambient.engine.updateOptions({ ...config, enabled: true });
    ambient.engine.setDisplayMode(resolveAmbientMode(scope));
    ambient.engine.refreshVideo(pickAmbientVideo());
    return { ok: true, mode };
  }

  const engine = new AmbientEngine({ ...config, enabled: true });
  const state: AmbientState = {
    engine,
    scope,
    videoTimer: 0,
    modeTimer: 0,
    cleanups: [],
  };
  ambient = state;

  const syncVideo = (): void => {
    if (ambient !== state) return;
    engine.refreshVideo(pickAmbientVideo());
  };
  const syncMode = (): void => {
    if (ambient !== state) return;
    engine.setDisplayMode(resolveAmbientMode(state.scope));
  };

  syncVideo();
  syncMode();
  state.videoTimer = window.setInterval(syncVideo, AMBIENT_VIDEO_POLL);
  state.modeTimer = window.setInterval(syncMode, AMBIENT_MODE_POLL);

  const onResize = (): void => engine.invalidate(true);
  const onFullscreen = (): void => {
    syncMode();
    engine.invalidate(true);
  };
  const onNavigate = (): void => {
    syncVideo();
    syncMode();
    engine.invalidate(true);
  };
  window.addEventListener('resize', onResize);
  document.addEventListener('fullscreenchange', onFullscreen);
  document.addEventListener('webkitfullscreenchange', onFullscreen);
  document.addEventListener('yt-navigate-finish', onNavigate);
  state.cleanups.push(() => {
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onFullscreen);
    document.removeEventListener('webkitfullscreenchange', onFullscreen);
    document.removeEventListener('yt-navigate-finish', onNavigate);
  });

  return { ok: true, mode };
}

handlers['ambient.set'] = (params) => {
  if (!params.enabled) {
    if (ambient) scheduleStopAmbient();
    else if (ambientStopTimer) {
      clearTimeout(ambientStopTimer);
      ambientStopTimer = 0;
    }
    return { ok: true, enabled: false };
  }
  const options: AmbientEngineOptions = {
    enabled: true,
    strength: clamp(Number(params.strength ?? 100), 0, 150),
    spread: clamp(Number(params.spread ?? 85), 0, 100),
    smoothing: clamp(Number(params.smoothing ?? 45), 0, 95),
    blur: clamp(Number(params.blur ?? 60), 20, 140),
    saturation: clamp(Number(params.saturation ?? 160), 50, 200),
    fps: clamp(Math.round(Number(params.fps ?? 30)), 30, 60),
    diffusion: params.diffusion === 'poisson' ? 'poisson' : 'gaussian',
    diffusionQuality: AMBIENT_QUALITIES.includes(params.diffusionQuality)
      ? (params.diffusionQuality as AmbientDiffusionQuality)
      : 'medium',
    diffusionDecay: clamp(Number(params.diffusionDecay ?? 60), 0, 100),
    diffusionIterations: clamp(Math.round(Number(params.diffusionIterations ?? 12)), 4, 32),
    diffusionFeather: clamp(Math.round(Number(params.diffusionFeather ?? 2)), 0, 4),
  };
  const scope: AmbientScope =
    params.scope === 'page' || params.scope === 'letterbox' ? params.scope : 'all';
  const result = startAmbient(options, scope);
  return { ...result, enabled: true };
};

handlers['ambient.get'] = () => ({
  enabled: Boolean(ambient) && ambientStopTimer === 0,
  attached: Boolean(ambient?.engine.attached),
  hasFrame: Boolean(ambient?.engine.painted),
});

/* ------------------------------------------------------------------ */
/* 音量均衡                                                            */
/* ------------------------------------------------------------------ */

interface AudioState {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  analyser: AnalyserNode;
  timer: number;
  targetDb: number;
  strength: number;
  silentTicks: number;
  video: HTMLVideoElement;
}

/** AudioContext 一旦与 media 元素绑定就不能真正"解绑"，因此跨启用复用同一份链路 */
let audioSource: { ctx: AudioContext; source: MediaElementAudioSourceNode; video: HTMLVideoElement } | null = null;
let audio: AudioState | null = null;

function stopLeveling(keepSource = true): void {
  if (!audio) return;
  clearInterval(audio.timer);
  try {
    audio.gain.disconnect();
    audio.analyser.disconnect();
  } catch {
    /* ignore */
  }
  try {
    audio.source.disconnect();
    // 直连保证关闭功能后仍有声音
    audio.source.connect(audio.ctx.destination);
  } catch {
    /* ignore */
  }
  audio = null;
  if (!keepSource) audioSource = null;
}

function getSharedSource(ctx: AudioContext, v: HTMLVideoElement): MediaElementAudioSourceNode {
  if (audioSource && audioSource.video === v && audioSource.ctx === ctx) return audioSource.source;
  const source = ctx.createMediaElementSource(v);
  audioSource = { ctx, source, video: v };
  return source;
}

handlers['audio.enable'] = ({ targetDb, strength }) => {
  const v = videoEl();
  if (!v) throw new Error('未找到 video 元素');
  if (isDrm(v)) return { ok: false, reason: 'DRM 内容无法接管音频链路' };
  if (audio) return { ok: true, mode: 'passthrough' };

  const AudioCtor: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return { ok: false, reason: '浏览器不支持 Web Audio' };

  const ctx = audioSource?.video === v ? audioSource.ctx : new AudioCtor();
  const source = getSharedSource(ctx, v);
  const gain = ctx.createGain();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;

  source.disconnect();
  source.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  void ctx.resume();

  const state: AudioState = {
    ctx,
    source,
    gain,
    analyser,
    timer: 0,
    targetDb: clamp(Number(targetDb ?? -18), -40, -6),
    strength: clamp(Number(strength ?? 0.8), 0, 1),
    silentTicks: 0,
    video: v,
  };
  audio = state;

  const buffer = new Float32Array(analyser.fftSize);

  state.timer = window.setInterval(() => {
    if (!audio) return;
    const current = videoEl();
    if (!current) return;
    try {
      analyser.getFloatTimeDomainData(buffer);
    } catch {
      return;
    }
    let sum = 0;
    for (let i = 0; i < buffer.length; i += 1) sum += buffer[i] * buffer[i];
    const rms = Math.sqrt(sum / buffer.length);

    // 只在"确实在放音"时判定静音，避免片头静音或用户主动静音造成误判
    if (!current.paused && !current.muted && current.currentTime > 1 && rms < 0.0008) {
      state.silentTicks += 1;
      if (state.silentTicks > 40) {
        // 约 4s 无任何信号：判定链路失效，恢复直连并上报
        stopLeveling();
        event('audio-error', { reason: '音频链路被静音（跨域限制），已恢复原始音量控制' });
        return;
      }
    } else {
      state.silentTicks = 0;
    }

    if (rms < 1e-6) return;
    const db = 20 * Math.log10(Math.max(rms, 1e-5));
    const wanted = clamp(10 ** ((state.targetDb - db) / 20), 0.45, 2.2);
    const desired = 1 + (wanted - 1) * state.strength;
    const now = state.ctx.currentTime;
    state.gain.gain.setTargetAtTime(desired, now, 0.4);
  }, 100);

  return { ok: true, mode: 'passthrough' };
};

handlers['audio.disable'] = () => {
  stopLeveling();
  return { ok: true };
};

/* ------------------------------------------------------------------ */
/* 事件：倍速变化 / 播放进度 / 页面导航                                */
/* ------------------------------------------------------------------ */

let hookedVideo: HTMLVideoElement | null = null;
let lastProgressAt = 0;

function hookVideoEvents(): void {
  const v = videoEl();
  if (!v || v === hookedVideo) return;
  hookedVideo = v;

  v.addEventListener('ratechange', () => {
    event('rate', { rate: v.playbackRate });
  });

  v.addEventListener('timeupdate', () => {
    const now = Date.now();
    if (now - lastProgressAt < 5000) return;
    lastProgressAt = now;
    event('progress', {
      videoId: videoId(),
      time: v.currentTime,
      duration: v.duration,
      rate: v.playbackRate,
    });
  });

  const emitState = () => {
    const p = player();
    event('player-state', {
      paused: v.paused,
      state: p?.getPlayerState?.() ?? -1,
      rate: v.playbackRate,
      videoId: videoId(),
    });
    // 暂停/结束时立刻上报进度，避免"看到 95% 就关页面"的情况漏记
    if (v.paused || v.ended) {
      lastProgressAt = Date.now();
      event('progress', {
        videoId: videoId(),
        time: v.currentTime,
        duration: v.duration,
        rate: v.playbackRate,
      });
    }
  };
  v.addEventListener('play', emitState);
  v.addEventListener('pause', emitState);
  v.addEventListener('ended', emitState);
}

function hookNavigation(): void {
  const fire = () => {
    document.dispatchEvent(new CustomEvent('yewlycat:navigate', { detail: String(location.href) }));
  };
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method] as (...args: unknown[]) => unknown;
    history[method] = function patched(this: History, ...args: unknown[]) {
      const result = original.apply(this, args);
      fire();
      return result;
    } as typeof history[typeof method];
  }
  window.addEventListener('popstate', fire);
  document.addEventListener('yt-navigate-finish', fire, true);
}

function installMessageHandler(): void {
  window.addEventListener('message', async (msgEvent) => {
    if (msgEvent.source !== window) return;
    const data = msgEvent.data as { __yc?: string; type?: string; id?: string; method?: string; params?: Params } | null;
    if (!data || data.__yc !== NS || !data.id) return;

    if (data.type === 'ping') {
      post({ id: data.id, result: { ready: true } });
      return;
    }
    if (data.type !== 'call') return;

    const handler = data.method ? handlers[data.method] : undefined;
    try {
      if (!handler) throw new Error(`未知方法：${data.method}`);
      const result = await handler(data.params ?? {});
      post({ id: data.id, result });
    } catch (error) {
      post({ id: data.id, error: (error as Error).message || String(error) });
    }
  });
}

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    const flag = window as unknown as { __yewlycatBridge?: boolean };
    if (flag.__yewlycatBridge) return;
    flag.__yewlycatBridge = true;

    installMessageHandler();
    hookNavigation();
    post({ type: 'event', event: { type: 'ready', payload: { version: 1 } } });

    window.setInterval(() => {
      hookVideoEvents();
    }, 1000);
  },
});
