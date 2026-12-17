import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings, parseImportedSettings } from '@/lib/settings';

describe('normalizeSettings', () => {
  it('空数据返回完整默认值', () => {
    const settings = normalizeSettings(undefined);
    expect(settings.player.speedMemory.lastSpeed).toBe(1);
    expect(settings.player.ambientLight.scope).toBe('all');
    expect(settings.player.ambientLight.preset).toBe('vivid');
    expect(settings.player.ambientLight.strength).toBe(100);
    expect(settings.player.ambientLight.diffusion).toBe('gaussian');
    expect(settings.player.ambientLight.fps).toBe(30);
    expect(settings.theme.mode).toBe('auto');
    expect(settings.feed.blockShorts).toBe(true);
    expect(settings.hotkeys.bindings.speedUp).toBe('Alt+ArrowUp');
  });

  it('补齐缺失字段而保留已有值', () => {
    const settings = normalizeSettings({ feed: { blockShorts: false } });
    expect(settings.feed.blockShorts).toBe(false);
    expect(settings.comments.timestampJump).toBe(true);
    expect(settings.modules.player).toBe(true);
  });

  it('纠正越界数值', () => {
    const settings = normalizeSettings({
      player: {
        speedMemory: { lastSpeed: 99, defaultSpeed: -3 },
        volumeLeveling: { strength: 5, targetDb: 20 },
        ambientLight: {
          strength: 999,
          spread: 200,
          smoothing: 120,
          blur: 999,
          saturation: 10,
          diffusion: 'oops',
          diffusionQuality: 'oops',
          diffusionDecay: 200,
          diffusionIterations: 99,
          diffusionFeather: 9,
          fps: 5,
          scope: 'oops',
          preset: 'oops',
        },
      },
      comments: { pagination: { pageSize: 10000 } },
      theme: { density: 9, accent: 'red', mode: 'sepia' },
    });
    expect(settings.player.speedMemory.lastSpeed).toBe(4);
    expect(settings.player.speedMemory.defaultSpeed).toBe(0.25);
    expect(settings.player.volumeLeveling.strength).toBe(1);
    expect(settings.player.volumeLeveling.targetDb).toBe(-6);
    expect(settings.player.ambientLight.strength).toBe(150);
    expect(settings.player.ambientLight.spread).toBe(100);
    expect(settings.player.ambientLight.smoothing).toBe(95);
    expect(settings.player.ambientLight.blur).toBe(140);
    expect(settings.player.ambientLight.saturation).toBe(50);
    expect(settings.player.ambientLight.diffusion).toBe('gaussian');
    expect(settings.player.ambientLight.diffusionQuality).toBe('medium');
    expect(settings.player.ambientLight.diffusionDecay).toBe(100);
    expect(settings.player.ambientLight.diffusionIterations).toBe(32);
    expect(settings.player.ambientLight.diffusionFeather).toBe(4);
    expect(settings.player.ambientLight.fps).toBe(30);
    expect(settings.player.ambientLight.scope).toBe('all');
    expect(settings.player.ambientLight.preset).toBe('vivid');
    expect(settings.comments.pagination.pageSize).toBe(200);
    expect(settings.theme.density).toBe(0);
    expect(settings.theme.accent).toBe('');
    expect(settings.theme.mode).toBe('auto');
  });

  it('环境光帧率上限锁在 30~60 之间', () => {
    expect(normalizeSettings({ player: { ambientLight: { fps: 10 } } }).player.ambientLight.fps).toBe(30);
    expect(normalizeSettings({ player: { ambientLight: { fps: 45.4 } } }).player.ambientLight.fps).toBe(45);
    expect(normalizeSettings({ player: { ambientLight: { fps: 120 } } }).player.ambientLight.fps).toBe(60);
    expect(normalizeSettings({ player: { ambientLight: { fps: 'abc' } } }).player.ambientLight.fps).toBe(30);
  });

  it('旧版环境光配置迁移到新的整页光晕参数', () => {
    const settings = normalizeSettings({
      player: {
        ambientLight: { enabled: true, intensity: 0.7, blur: 28, pageBackground: true, edgeGlow: false, preset: 'vibrant' },
      },
    });
    const ambient = settings.player.ambientLight;
    expect(ambient.enabled).toBe(true);
    expect(ambient.preset).toBe('vivid');
    expect(ambient.scope).toBe('all');
    expect(ambient.strength).toBe(100);
    expect(ambient.spread).toBe(85);
    expect('intensity' in ambient).toBe(false);
    expect('pageBackground' in ambient).toBe(false);
  });

  it('数组整体替换而不是合并', () => {
    const settings = normalizeSettings({ feed: { blockRules: { keywords: ['a', 'b'] } } });
    expect(settings.feed.blockRules.keywords).toEqual(['a', 'b']);
    expect(settings.feed.blockRules.channels).toEqual([]);
  });

  it('缺省版本号被强制为当前 schema', () => {
    const settings = normalizeSettings({ schemaVersion: 0 });
    expect(settings.schemaVersion).toBe(DEFAULT_SETTINGS.schemaVersion);
  });

  it('归一化不会污染默认值对象', () => {
    normalizeSettings({ player: { speedMemory: { lastSpeed: 99, channelSpeeds: { '/@x': 3 } } } });
    expect(DEFAULT_SETTINGS.player.speedMemory.lastSpeed).toBe(1);
    expect(DEFAULT_SETTINGS.player.speedMemory.channelSpeeds).toEqual({});
  });
});

describe('parseImportedSettings', () => {
  it('支持导出包装格式', () => {
    const text = JSON.stringify({
      app: 'YewlyCat',
      schemaVersion: 1,
      settings: { feed: { blockShorts: false } },
    });
    expect(parseImportedSettings(text).feed.blockShorts).toBe(false);
  });

  it('支持裸配置对象', () => {
    const text = JSON.stringify({ theme: { density: 5 } });
    expect(parseImportedSettings(text).theme.density).toBe(5);
  });

  it('非法 JSON 抛出可读错误', () => {
    expect(() => parseImportedSettings('{oops')).toThrowError(/JSON/);
  });

  it('字段完全不匹配时拒绝导入', () => {
    expect(() => parseImportedSettings(JSON.stringify({ hello: 1 }))).toThrowError(/YewlyCat/);
  });
});
