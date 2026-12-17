/**
 * 视频环境光（Ambilight）类型定义。
 * 渲染思路参考 BewlyCat 的 ambilight 实现：整页画布 + 高斯模糊 / 泊松扩散两种算法。
 */

export type AmbientScope = 'page' | 'all' | 'letterbox';

export type AmbientPreset = 'soft' | 'cinema' | 'vivid';

export type AmbientDiffusionMode = 'gaussian' | 'poisson';

export type AmbientDiffusionQuality = 'ultra-low' | 'low' | 'medium' | 'high' | 'ultra-high';

export type AmbientDisplayMode = 'off' | 'normal' | 'theater' | 'fullscreen';

export interface AmbientEngineOptions {
  enabled: boolean;
  /** 0~150（%）：<=100 以透明度减弱，>100 额外提亮 */
  strength: number;
  /** 0~100：光晕扩散范围，40 以内为局部光晕，40~100 平滑扩展到铺满视口 */
  spread: number;
  /** 0~95（%）：帧间指数平滑强度，越大越柔和但越滞后 */
  smoothing: number;
  /** 20~140（px）：高斯模糊半径 */
  blur: number;
  /** 50~200（%）：饱和度 */
  saturation: number;
  /** 帧率上限（fps） */
  fps: number;
  diffusion: AmbientDiffusionMode;
  diffusionQuality: AmbientDiffusionQuality;
  /** 0~100：泊松模式颜色衰减速度 */
  diffusionDecay: number;
  /** 4~32：泊松求解迭代次数 */
  diffusionIterations: number;
  /** 0~4：泊松模式外边界羽化格数 */
  diffusionFeather: number;
}

/** 三档预设参数（与 BewlyCat 的 soft / cinema / vivid 对齐） */
export const AMBIENT_PRESETS: Record<
  AmbientPreset,
  Pick<AmbientEngineOptions, 'strength' | 'spread' | 'smoothing' | 'blur' | 'saturation'>
> = {
  soft: { strength: 55, spread: 25, smoothing: 80, blur: 85, saturation: 110 },
  cinema: { strength: 80, spread: 40, smoothing: 65, blur: 72, saturation: 130 },
  vivid: { strength: 100, spread: 85, smoothing: 45, blur: 60, saturation: 160 },
};
