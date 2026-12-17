/**
 * 配置模型：单一数据源。
 * 所有模块只通过 Settings 读取配置，不在各处散落魔法数字。
 */

import {
  AMBIENT_PRESETS,
  type AmbientDiffusionMode,
  type AmbientDiffusionQuality,
  type AmbientPreset,
  type AmbientScope,
} from '@/lib/ambient/types';

export const SCHEMA_VERSION = 1;

export type ModuleKey = 'player' | 'feed' | 'comments' | 'theme' | 'hotkeys';

export type HotkeyAction =
  | 'speedUp'
  | 'speedDown'
  | 'speedReset'
  | 'screenshot'
  | 'prevFrame'
  | 'nextFrame'
  | 'toggleAmbient'
  | 'openSettings';

export interface Settings {
  schemaVersion: number;
  modules: Record<ModuleKey, boolean>;
  player: {
    speedMemory: {
      enabled: boolean;
      defaultSpeed: number;
      perChannel: boolean;
      /** 上次使用的倍速，作为新视频的恢复值 */
      lastSpeed: number;
      /** channelId -> rate */
      channelSpeeds: Record<string, number>;
    };
    preciseSpeed: {
      enabled: boolean;
      step: number;
      min: number;
      max: number;
    };
    widescreen: {
      enabled: boolean;
      scrollToComments: boolean;
      /** 剧场模式下右侧栏宽度（px） */
      secondaryWidth: number;
    };
    playlist: {
      disableAutoplay: boolean;
    };
    volumeLeveling: {
      enabled: boolean;
      /** 目标响度（dBFS），-18 为常见网络视频基准 */
      targetDb: number;
      /** 0~1，修正强度 */
      strength: number;
    };
    ambientLight: {
      enabled: boolean;
      /** 光效预设：柔和 / 影院 / 炫彩（手动调整参数后可偏离预设） */
      preset: AmbientPreset;
      /** 生效范围：page 仅普通页面 / all 整页 + 全屏 / letterbox 仅全屏黑边 */
      scope: AmbientScope;
      /** 0~150（%）：<=100 以透明度减弱，>100 额外提亮 */
      strength: number;
      /** 0~100：光晕扩散范围 */
      spread: number;
      /** 0~95（%）：帧间平滑强度 */
      smoothing: number;
      /** 20~140（px）：高斯模糊半径 */
      blur: number;
      /** 50~200（%）：饱和度 */
      saturation: number;
      /** 渲染算法：高斯模糊 / 泊松扩散 */
      diffusion: AmbientDiffusionMode;
      diffusionQuality: AmbientDiffusionQuality;
      /** 0~100：泊松颜色衰减速度 */
      diffusionDecay: number;
      /** 4~32：泊松迭代次数 */
      diffusionIterations: number;
      /** 0~4：泊松外边界羽化格数 */
      diffusionFeather: number;
      /** 渲染帧率上限（fps）：30~60，默认 30 */
      fps: number;
    };
    frameTools: {
      enabled: boolean;
    };
  };
  feed: {
    blockShorts: boolean;
    heatFilter: {
      enabled: boolean;
      minViewsPerDay: number;
    };
    watched: {
      enabled: boolean;
      hideWatched: boolean;
    };
    feedNav: {
      enabled: boolean;
    };
    blockRules: {
      keywords: string[];
      channels: string[];
      useRegex: boolean;
    };
  };
  comments: {
    treeView: boolean;
    keywordFilter: {
      enabled: boolean;
      keywords: string[];
      useRegex: boolean;
    };
    timestampJump: boolean;
    pagination: {
      enabled: boolean;
      pageSize: number;
    };
  };
  theme: {
    /** 主题模式：跟随 YouTube / 强制浅色 / 强制深色 */
    mode: 'auto' | 'light' | 'dark';
    /** 空字符串表示使用 YouTube 默认色 */
    accent: string;
    /** 0 = 跟随 YouTube 默认；3~6 = 首页网格列数 */
    density: number;
    hideSidebar: boolean;
    hideComments: boolean;
    hideLive: boolean;
    hideShortsEntry: boolean;
  };
  hotkeys: {
    enabled: boolean;
    bindings: Record<HotkeyAction, string>;
  };
  advanced: {
    debug: boolean;
  };
}

export const DEFAULT_BINDINGS: Record<HotkeyAction, string> = {
  speedUp: 'Alt+ArrowUp',
  speedDown: 'Alt+ArrowDown',
  speedReset: 'Alt+0',
  screenshot: 'Alt+Shift+S',
  prevFrame: 'Alt+Comma',
  nextFrame: 'Alt+Period',
  toggleAmbient: 'Alt+L',
  openSettings: 'Alt+Shift+Y',
};

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: SCHEMA_VERSION,
  modules: {
    player: true,
    feed: true,
    comments: true,
    theme: true,
    hotkeys: true,
  },
  player: {
    speedMemory: {
      enabled: true,
      defaultSpeed: 1,
      perChannel: false,
      lastSpeed: 1,
      channelSpeeds: {},
    },
    preciseSpeed: { enabled: true, step: 0.05, min: 0.25, max: 4 },
    widescreen: { enabled: true, scrollToComments: true, secondaryWidth: 402 },
    playlist: { disableAutoplay: true },
    volumeLeveling: { enabled: false, targetDb: -18, strength: 0.8 },
    ambientLight: {
      enabled: false,
      preset: 'vivid',
      scope: 'all',
      ...AMBIENT_PRESETS.vivid,
      diffusion: 'gaussian',
      diffusionQuality: 'medium',
      diffusionDecay: 60,
      diffusionIterations: 12,
      diffusionFeather: 2,
      fps: 30,
    },
    frameTools: { enabled: true },
  },
  feed: {
    blockShorts: true,
    heatFilter: { enabled: false, minViewsPerDay: 2000 },
    watched: { enabled: true, hideWatched: false },
    feedNav: { enabled: true },
    blockRules: { keywords: [], channels: [], useRegex: false },
  },
  comments: {
    treeView: true,
    keywordFilter: { enabled: false, keywords: [], useRegex: false },
    timestampJump: true,
    pagination: { enabled: false, pageSize: 50 },
  },
  theme: {
    mode: 'auto',
    accent: '',
    density: 0,
    hideSidebar: false,
    hideComments: false,
    hideLive: false,
    hideShortsEntry: false,
  },
  hotkeys: {
    enabled: true,
    bindings: { ...DEFAULT_BINDINGS },
  },
  advanced: {
    debug: false,
  },
};

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 深合并：以默认值为骨架补齐缺失字段。
 * 数组整体替换（用户列表不允许被默认值污染）。
 */
export function mergeSettings<T>(base: T, patch: unknown): T {
  if (!isPlainObject(patch) || !isPlainObject(base)) return base;
  const out: PlainObject = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const current = out[key];
    if (isPlainObject(value) && isPlainObject(current)) {
      out[key] = mergeSettings(current, value);
    } else if (value !== undefined && value !== null) {
      out[key] = value;
    }
  }
  return out as T;
}

/** 读取时统一走一遍：版本迁移 + 默认值合并 + 关键字段纠正 */
export function normalizeSettings(raw: unknown): Settings {
  // 先深拷贝默认值：后续归一化会就地写入，不能污染 DEFAULT_SETTINGS
  const merged = mergeSettings(structuredClone(DEFAULT_SETTINGS), raw);
  const settings: Settings = { ...merged, schemaVersion: SCHEMA_VERSION };

  // 防御性纠正：避免脏数据把播放器拖到 100x 或负值
  const p = settings.player;
  p.speedMemory.lastSpeed = clamp(p.speedMemory.lastSpeed, 0.25, 4);
  p.speedMemory.defaultSpeed = clamp(p.speedMemory.defaultSpeed, 0.25, 4);
  p.preciseSpeed.step = clamp(p.preciseSpeed.step, 0.01, 0.5);
  p.volumeLeveling.targetDb = clamp(p.volumeLeveling.targetDb, -40, -6);
  p.volumeLeveling.strength = clamp(p.volumeLeveling.strength, 0, 1);
  const ambient = p.ambientLight;
  // 旧版环境光配置（intensity / pageBackground / edgeGlow / theaterOnly）迁移到新的整页光晕模型
  const rawAmbient =
    raw && typeof raw === 'object'
      ? ((raw as PlainObject).player as PlainObject | undefined)?.ambientLight
      : undefined;
  const legacyAmbient =
    isPlainObject(rawAmbient) &&
    !('spread' in rawAmbient) &&
    ('intensity' in rawAmbient || 'pageBackground' in rawAmbient || 'edgeGlow' in rawAmbient);
  if (legacyAmbient) {
    ambient.preset = 'vivid';
    Object.assign(ambient, AMBIENT_PRESETS.vivid);
    ambient.scope = 'all';
  }
  if ((ambient.preset as string) === 'vibrant') ambient.preset = 'vivid';
  if (!['soft', 'cinema', 'vivid'].includes(ambient.preset)) ambient.preset = 'vivid';
  if (!['page', 'all', 'letterbox'].includes(ambient.scope)) ambient.scope = 'all';
  ambient.strength = clamp(Math.round(ambient.strength), 0, 150);
  ambient.spread = clamp(Math.round(ambient.spread), 0, 100);
  ambient.smoothing = clamp(Math.round(ambient.smoothing), 0, 95);
  ambient.blur = clamp(Math.round(ambient.blur), 20, 140);
  ambient.saturation = clamp(Math.round(ambient.saturation), 50, 200);
  if (ambient.diffusion !== 'gaussian' && ambient.diffusion !== 'poisson') {
    ambient.diffusion = 'gaussian';
  }
  if (!['ultra-low', 'low', 'medium', 'high', 'ultra-high'].includes(ambient.diffusionQuality)) {
    ambient.diffusionQuality = 'medium';
  }
  ambient.diffusionDecay = clamp(Math.round(ambient.diffusionDecay), 0, 100);
  ambient.diffusionIterations = clamp(Math.round(ambient.diffusionIterations), 4, 32);
  ambient.diffusionFeather = clamp(Math.round(ambient.diffusionFeather), 0, 4);
  // 帧率上限下限锁 30：过低会明显卡顿，过高收益有限且更耗电
  ambient.fps = clamp(Math.round(ambient.fps), 30, 60);
  const legacyKeys = ambient as unknown as PlainObject;
  delete legacyKeys.intensity;
  delete legacyKeys.pageBackground;
  delete legacyKeys.edgeGlow;
  delete legacyKeys.theaterOnly;
  p.widescreen.secondaryWidth = clamp(p.widescreen.secondaryWidth, 300, 720);

  settings.comments.pagination.pageSize = clamp(Math.round(settings.comments.pagination.pageSize), 10, 200);
  settings.theme.density = [0, 3, 4, 5, 6].includes(settings.theme.density) ? settings.theme.density : 0;
  if (!['auto', 'light', 'dark'].includes(settings.theme.mode)) settings.theme.mode = 'auto';

  if (settings.theme.accent && !/^#[0-9a-f]{6}$/i.test(settings.theme.accent)) {
    settings.theme.accent = '';
  }

  // 快捷键补齐
  settings.hotkeys.bindings = { ...DEFAULT_BINDINGS, ...settings.hotkeys.bindings };
  return settings;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** 导入前校验：必须是对象，且至少命中一个已知顶层字段 */
export function parseImportedSettings(text: string): Settings {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('JSON 格式错误，无法解析');
  }
  if (!isPlainObject(data)) throw new Error('配置文件根节点必须是对象');
  // 兼容导出包装格式 { app, schemaVersion, settings }
  const body = isPlainObject(data.settings) ? data.settings : data;
  const known = ['modules', 'player', 'feed', 'comments', 'theme', 'hotkeys', 'advanced'];
  if (!known.some((key) => key in body)) {
    throw new Error('不是 YewlyCat 的配置文件（未检测到已知字段）');
  }
  return normalizeSettings(body);
}

export function toExportObject(settings: Settings): Record<string, unknown> {
  return {
    app: 'YewlyCat',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings,
  };
}
