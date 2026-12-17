/**
 * 帧间指数平滑：dt 为距上一帧的毫秒数，smoothing 为 0~95 的强度。
 * smoothing 越大，时间常数越长，颜色过渡越柔和但跟随越慢。
 */
export function blendAlpha(dt: number, smoothing: number): number {
  return smoothing === 0 ? 1 : 1 - Math.exp(-Math.max(0, dt) / (20 + smoothing * 4.2));
}
