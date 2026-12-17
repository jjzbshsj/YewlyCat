/**
 * 视频环境光引擎（整页画布版）。
 *
 * 核心思路与 BewlyCat 的 ambilight 保持一致：
 *  - 在页面最底层（z-index: -1）放一块画布，尺寸覆盖「视频画面 + 扩散范围」，页面容器透明化后光晕铺满整页；
 *  - 高斯模式：每帧把视频缩到 256px 宽，靠 CSS blur + saturate + brightness 完成模糊与调色，
 *    帧间用指数平滑（globalAlpha 叠加）过渡；
 *  - 泊松模式：低分辨率网格上用红黑 SOR 迭代求解屏蔽泊松方程，颜色与透明度一起向外扩散，不依赖 CSS 模糊；
 *  - 全屏时宿主挂进 #movie_player 舞台，视频保持 contain，黑边区域由光晕填满。
 */

import { AmbientDiffusionField, type DiffusionFieldGeometry } from './diffusion-field';
import { contentRect, glowGeometry, letterboxMargins } from './geometry';
import { blendAlpha } from './math';
import type {
  AmbientDiffusionQuality,
  AmbientDisplayMode,
  AmbientEngineOptions,
} from './types';

const SAMPLE_WIDTH = 256;
const SAMPLE_HEIGHT = 144;
const MIN_DIFFUSION_SIZE = 24;
const DIFFUSION_INITIAL_ITERATIONS = 32;
const DIFFUSION_MIN_ITERATIONS = 4;
const POISSON_SPREAD = 100;
const FULLSCREEN_LETTERBOX_MIN_PX = 3;

const DIFFUSION_QUALITY_RESOLUTIONS: Record<AmbientDiffusionQuality, { width: number; height: number }> = {
  'ultra-low': { width: 80, height: 45 },
  low: { width: 112, height: 63 },
  medium: { width: 160, height: 90 },
  high: { width: 224, height: 126 },
  'ultra-high': { width: 320, height: 180 },
};

const STYLE_ID = 'yc-ambient-style';
const HOST_ID = 'yc-ambient-host';
const STAGE_CLASS = 'yc-ambient-stage';
const STAGE_RELATIVE_CLASS = 'yc-ambient-stage--relative';
const STAGE_PASSTHROUGH_CLASS = 'yc-ambient-stage-passthrough';
const STAGE_VIDEO_LAYER_CLASS = 'yc-ambient-stage-video-layer';
const STAGE_VIDEO_LAYER_STATIC_CLASS = 'yc-ambient-stage-video-layer--static';
const STAGE_HOST_CLASS = 'yc-ambient-stage-host';

const HOST_RESIZE_DELAY = 250;
const PAGE_CHROME_ATTR = 'data-yc-ambient';

interface DiffusionLayout {
  key: string;
  geometry: DiffusionFieldGeometry;
}

interface EngineLayout {
  signature: string;
  contentWidth: number;
  contentHeight: number;
  contentOffsetX: number;
  contentOffsetY: number;
  marginX: number;
  marginY: number;
  glowWidth: number;
  glowHeight: number;
  visualBlur: number;
  videoRectWidth: number;
  videoRectHeight: number;
  documentContentLeft: number;
  documentContentTop: number;
  openBoundary: boolean;
  fullscreenBleed: number;
  stageWidth: number;
  stageHeight: number;
}

const ENGINE_STYLE = `
  /* 环境光宿主：铺在页面内容下方，整页透明化后光晕从内容后面透出 */
  #${HOST_ID}{position:absolute;left:0;top:0;width:100%;height:0;pointer-events:none!important;z-index:-1;overflow:hidden;contain:layout style;opacity:1;visibility:visible}
  #${HOST_ID}.is-pending,#${HOST_ID}.is-sleeping{opacity:0!important;visibility:hidden!important}
  #${HOST_ID}.is-sleeping-immediate{transition:none!important}
  #${HOST_ID}>canvas{position:absolute;left:0;top:0;display:block;pointer-events:none}

  /* 全屏舞台：宿主挂进播放器，视频包裹链透明穿透，黑边显示环境光 */
  #${HOST_ID}.${STAGE_HOST_CLASS}{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;z-index:0!important;overflow:hidden!important;pointer-events:none!important}
  #movie_player.${STAGE_CLASS}{isolation:isolate!important;background:#000!important}
  #movie_player.${STAGE_RELATIVE_CLASS}{position:relative!important}
  #movie_player.${STAGE_CLASS}>.${STAGE_VIDEO_LAYER_CLASS}{z-index:1}
  #movie_player.${STAGE_CLASS}>.${STAGE_VIDEO_LAYER_STATIC_CLASS}{position:relative}
  #movie_player .${STAGE_PASSTHROUGH_CLASS}{background:transparent!important;box-shadow:none!important}
  #movie_player.${STAGE_CLASS} video{background:transparent!important}

  /* 页面透明化：仅播放页环境光激活时生效，让底层画布透出来 */
  html[${PAGE_CHROME_ATTR}="on"]{overflow-x:clip}
  html[${PAGE_CHROME_ATTR}="on"] body{isolation:isolate}
  html[${PAGE_CHROME_ATTR}="on"] :is(ytd-app,ytd-app #background,ytd-app #content,#page-manager,ytd-watch-flexy,#columns,#primary,#primary-inner,#secondary,#secondary-inner,ytd-watch-metadata,ytd-video-secondary-info-renderer,#below,ytd-comments,ytd-comment-thread-renderer,#related,ytd-compact-video-renderer,ytd-compact-playlist-renderer,ytd-compact-radio-renderer,ytd-playlist-panel-renderer,ytd-playlist-panel-video-renderer,#masthead-container,ytd-masthead,ytd-masthead #background,ytd-masthead #frosted-glass,#chips-wrapper,ytd-feed-filter-chip-bar-renderer,#chips,#guide,ytd-guide-renderer,ytd-mini-guide-renderer,ytd-browse,ytd-two-column-browse-results-renderer,ytd-rich-grid-renderer,ytd-section-list-renderer){background:transparent!important;backdrop-filter:none!important}

  /* 顶栏：不做磨砂，整条直接透明，透出底层环境光 */
  html[${PAGE_CHROME_ATTR}="on"] :is(#masthead-container,ytd-masthead,ytd-masthead #background,ytd-masthead #frosted-glass,#masthead-container #background){background:transparent!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important}

  /* 搜索框：去掉实心底色与模糊，直接透明让环境光透出，仅保留一圈细描边提示输入区域 */
  html[${PAGE_CHROME_ATTR}="on"] :is(.ytSearchboxComponentInputBox,ytd-searchbox #container,ytd-searchbox #search-form){background:transparent!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.45)!important}
  html[${PAGE_CHROME_ATTR}="on"] :is(.ytSearchboxComponentSearchButton,ytd-searchbox #search-icon-legacy){background:transparent!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important}
  html[${PAGE_CHROME_ATTR}="on"][dark] :is(.ytSearchboxComponentInputBox,ytd-searchbox #container,ytd-searchbox #search-form){box-shadow:inset 0 0 0 1px rgba(255,255,255,.26)!important}

  /* 视频信息区：hover 只做极轻微提亮，不要出现高对比白底 */
  html[${PAGE_CHROME_ATTR}="on"] ytd-watch-metadata :is(#description,#description-inline-expander,#bottom-row,#expandable-metadata){background:transparent!important;background-image:none!important;border-color:transparent!important;box-shadow:none!important;transition:background-color 140ms ease}
  html[${PAGE_CHROME_ATTR}="on"] ytd-watch-metadata :is(#description,#description-inline-expander,#bottom-row,#expandable-metadata):hover{background-color:rgba(0,0,0,.05)!important}
  html[${PAGE_CHROME_ATTR}="on"][dark] ytd-watch-metadata :is(#description,#description-inline-expander,#bottom-row,#expandable-metadata):hover{background-color:rgba(255,255,255,.07)!important}
  html[${PAGE_CHROME_ATTR}="on"] ytd-watch-metadata{--yc-desc-surface:rgba(0,0,0,.045);--yc-desc-surface-hover:rgba(0,0,0,.07)}
  html[dark][${PAGE_CHROME_ATTR}="on"] ytd-watch-metadata{--yc-desc-surface:rgba(255,255,255,.05);--yc-desc-surface-hover:rgba(255,255,255,.08)}
  html[${PAGE_CHROME_ATTR}="on"] ytd-watch-metadata :is(#description,#description-inline-expander,ytd-text-inline-expander){background-color:var(--yc-desc-surface)!important;background-image:none!important;transition:background-color 160ms ease}
  html[${PAGE_CHROME_ATTR}="on"] ytd-watch-metadata :is(#description,#description-inline-expander,ytd-text-inline-expander):is(:hover,:focus-within){background-color:var(--yc-desc-surface-hover)!important}

  /* 搜索联想下拉：磨砂玻璃，避免在光晕上出现实色白/黑块 */
  html[${PAGE_CHROME_ATTR}="on"] :is(#search-suggestions,ytd-searchbox-suggestions,yt-searchbox-suggestions,#suggestions,#suggestions-container,tp-yt-iron-dropdown,[role="listbox"]){background:rgba(255,255,255,.68)!important;background-image:none!important;backdrop-filter:blur(26px) saturate(1.2);-webkit-backdrop-filter:blur(26px) saturate(1.2);border:1px solid rgba(0,0,0,.08)!important;border-radius:0 0 16px 16px;box-shadow:0 18px 40px rgba(0,0,0,.28);overflow:hidden}
  html[${PAGE_CHROME_ATTR}="on"][dark] :is(#search-suggestions,ytd-searchbox-suggestions,yt-searchbox-suggestions,#suggestions,#suggestions-container,tp-yt-iron-dropdown,[role="listbox"]){background:rgba(22,24,29,.72)!important;border-color:rgba(255,255,255,.1)!important}
  html[${PAGE_CHROME_ATTR}="on"] :is(#search-suggestions,ytd-searchbox-suggestions,yt-searchbox-suggestions,[role="listbox"]) *{background-color:transparent!important;background-image:none!important;box-shadow:none!important}

  /* 评论区：半透明玻璃卡片，压住光晕保证文字清晰 */
  html[${PAGE_CHROME_ATTR}="on"] ytd-watch-flexy #comments{background:rgba(255,255,255,.72)!important;backdrop-filter:blur(22px) saturate(1.05);-webkit-backdrop-filter:blur(22px) saturate(1.05);border:1px solid rgba(0,0,0,.05)!important;border-radius:18px;overflow:hidden}
  html[${PAGE_CHROME_ATTR}="on"][dark] ytd-watch-flexy #comments{background:rgba(18,20,24,.66)!important;border-color:rgba(255,255,255,.06)!important}
`;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class AmbientEngine {
  private options: AmbientEngineOptions;
  private mode: AmbientDisplayMode = 'off';
  private host: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private video: HTMLVideoElement | null = null;
  private videoCleanups: Array<() => void> = [];
  private videoResizeObserver: ResizeObserver | null = null;
  private videoIntersectionObserver: IntersectionObserver | null = null;

  private rafId = 0;
  private layoutRafId = 0;
  private layoutDirty = true;
  private needsForceDraw = false;
  private hasPainted = false;
  private isSleeping = true;
  private lastDrawTime = 0;
  /** 画面暂时不可见（布局过渡/切视频空档）的起始时间，短暂隐藏不立即休眠以免页面闪白 */
  private hiddenSince = 0;
  private layout: EngineLayout | null = null;

  private hostDocumentLeft = 0;
  private hostDocumentTop = 0;
  private hostSized = false;
  private hostResizeTimer = 0;
  private lastHostMeasure = 0;

  private stageElem: HTMLElement | null = null;
  private observedStageElem: HTMLElement | null = null;
  private stageVideoLayerElem: HTMLElement | null = null;
  private stagePassthroughElems: HTMLElement[] = [];
  private stageResizeObserver: ResizeObserver | null = null;

  private videoObjectFit = 'contain';
  private sourceCanvas: HTMLCanvasElement | null = null;
  private sourceCtx: CanvasRenderingContext2D | null = null;

  private diffusionField: AmbientDiffusionField | null = null;
  private diffusionLayout: DiffusionLayout | null = null;
  private diffusionKey = '';
  private diffusionFallback = false;
  private diffusionNeedsReset = true;
  private diffusionIterations: number;

  constructor(options: AmbientEngineOptions) {
    this.options = { ...options };
    this.diffusionIterations = this.getConfiguredIterations();
  }

  /* ------------------------------ 对外接口 ------------------------------ */

  public get attached(): boolean {
    return Boolean(this.host && document.contains(this.host));
  }

  public get painted(): boolean {
    return this.hasPainted;
  }

  public setDisplayMode(mode: AmbientDisplayMode): void {
    if (this.mode === mode) return;
    const previous = this.mode;
    this.mode = mode;

    if (mode === 'off') {
      this.stopLoop();
      if (this.stageElem || this.observedStageElem) this.unmountHostFromStage(true, true);
      this.setSleeping(true);
      this.syncPageChrome();
      return;
    }

    if (previous === 'fullscreen' && mode !== 'fullscreen') {
      this.unmountHostFromStage(true, true);
      this.layout = null;
      this.diffusionNeedsReset = true;
    } else if (previous !== 'fullscreen' && mode === 'fullscreen') {
      this.layout = null;
      this.diffusionNeedsReset = true;
    }

    this.invalidate(true);
  }

  public updateOptions(partial: Partial<AmbientEngineOptions>): void {
    const previousDiffusion = this.options.diffusion;
    const previousIterations = this.options.diffusionIterations;
    const previousFps = this.options.fps;
    this.options = { ...this.options, ...partial };

    if (previousDiffusion !== this.options.diffusion) {
      this.diffusionFallback = false;
      this.diffusionIterations = this.getConfiguredIterations();
      this.resetDiffusionField();
    } else if (previousIterations !== this.options.diffusionIterations) {
      this.diffusionIterations = this.getConfiguredIterations();
    }

    if (partial.strength !== undefined || partial.saturation !== undefined) {
      this.applyCanvasStyles(this.usesDiffusion() ? 0 : this.layout?.visualBlur || this.options.blur);
    }

    if (!this.isEffectivelyEnabled()) {
      this.stopLoop();
      this.setSleeping(true);
      return;
    }
    // 帧率变化需要重建节拍，下一帧布局回调会按新帧率重新启动循环
    if (this.options.fps !== previousFps) this.stopLoop();
    this.invalidate(true);
  }

  /** 绑定新的视频元素；传 null 表示当前没有可用视频 */
  public bindVideo(video: HTMLVideoElement | null): void {
    if (this.video === video) return;
    this.unbindVideo();
    this.video = video;
    if (!video) {
      this.setSleeping(true);
      return;
    }
    this.ensureDom();
    this.bindVideoEvents();
    this.layoutDirty = true;
    this.invalidate(true);
  }

  /** 轮询刷新：换视频时重新绑定；原 video 被移除时解绑；休眠时补一次唤醒兜底 */
  public refreshVideo(video: HTMLVideoElement | null): void {
    if (video && video !== this.video) {
      this.bindVideo(video);
    } else if (!video && this.video && !this.video.isConnected) {
      this.bindVideo(null);
    }
    if (
      this.video &&
      this.isSleeping &&
      this.mode !== 'off' &&
      this.isEffectivelyEnabled() &&
      this.video.readyState >= 2
    ) {
      const r = this.video.getBoundingClientRect();
      if (this.isVideoVisible(r)) this.invalidate(true);
    }
  }

  public invalidate(force = false): void {
    if (!this.isEffectivelyEnabled() || this.mode === 'off') {
      this.stopLoop();
      this.setSleeping(true);
      this.syncPageChrome();
      return;
    }
    this.layoutDirty = true;
    if (force) this.needsForceDraw = true;
    if (this.layoutRafId) return;

    this.layoutRafId = requestAnimationFrame(() => {
      this.layoutRafId = 0;
      this.updateLayout();
      if (this.isAllowed()) {
        if (this.needsForceDraw || !this.hasPainted) this.drawSingleFrame(true);
        if (this.video && !this.video.paused) this.startLoop();
      }
      this.needsForceDraw = false;
    });
  }

  public destroy(): void {
    this.stopLoop();
    if (this.layoutRafId) {
      cancelAnimationFrame(this.layoutRafId);
      this.layoutRafId = 0;
    }
    this.cancelHostResize();
    this.unbindVideo();
    this.unmountHostFromStage(false, true);
    this.host?.remove();
    this.host = null;
    this.canvas = null;
    this.ctx = null;
    this.layout = null;
    this.sourceCanvas = null;
    this.sourceCtx = null;
    this.resetDiffusionField();
    document.documentElement.removeAttribute(PAGE_CHROME_ATTR);
    document.getElementById(STYLE_ID)?.remove();
  }

  /* ------------------------------ 基础状态 ------------------------------ */

  private isEffectivelyEnabled(): boolean {
    return this.options.enabled && this.options.strength > 0;
  }

  private isAllowed(): boolean {
    return (
      this.mode !== 'off' &&
      this.isEffectivelyEnabled() &&
      Boolean(this.video?.isConnected) &&
      Boolean(this.host)
    );
  }

  private usesDiffusion(): boolean {
    return this.options.diffusion !== 'gaussian' && !this.diffusionFallback;
  }

  private getEffectiveSpread(): number {
    return this.usesDiffusion() ? POISSON_SPREAD : this.options.spread;
  }

  private getConfiguredIterations(): number {
    return clamp(Math.round(this.options.diffusionIterations), 4, 32);
  }

  private ensureStyle(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = ENGINE_STYLE;
    (document.head ?? document.documentElement).appendChild(style);
  }

  private ensureDom(): void {
    this.ensureStyle();
    if (this.host && this.canvas) return;
    const host = document.createElement('div');
    host.id = HOST_ID;
    host.className = this.isSleeping ? 'is-pending is-sleeping' : 'is-pending';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:0;pointer-events:none!important;z-index:-1;overflow:hidden;contain:layout style;';

    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_WIDTH;
    canvas.height = SAMPLE_HEIGHT;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    host.appendChild(canvas);

    const parent = document.body ?? document.documentElement;
    parent.insertBefore(host, parent.firstChild);

    this.host = host;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.applyCanvasStyles();
  }

  private applyCanvasStyles(effectiveBlur?: number): void {
    if (!this.canvas) return;
    const { blur, saturation, strength } = this.options;
    const blurValue = effectiveBlur ?? blur;
    const blurFilter = this.usesDiffusion() ? '' : `blur(${Math.max(10, blurValue)}px) `;
    this.canvas.style.filter = `${blurFilter}saturate(${saturation}%) brightness(${Math.max(1, strength / 100)})`;
    this.canvas.style.opacity = `${Math.min(1, Math.max(0, strength / 100))}`;
  }

  private syncPageChrome(): void {
    const pageMode = this.mode === 'normal' || this.mode === 'theater';
    if (pageMode && this.hasPainted && !this.isSleeping) {
      if (document.documentElement.getAttribute(PAGE_CHROME_ATTR) !== 'on') {
        document.documentElement.setAttribute(PAGE_CHROME_ATTR, 'on');
      }
    } else if (document.documentElement.hasAttribute(PAGE_CHROME_ATTR)) {
      document.documentElement.removeAttribute(PAGE_CHROME_ATTR);
    }
  }

  private wakeAfterLayout(): void {
    if (!this.isSleeping) return;
    this.isSleeping = false;
    this.hiddenSince = 0;
    this.host?.classList.remove('is-sleeping', 'is-sleeping-immediate');
    this.needsForceDraw = true;
    this.syncPageChrome();
  }

  private setSleeping(sleeping: boolean, immediate = false): void {
    if (sleeping && immediate && this.host) this.host.classList.add('is-sleeping-immediate');
    if (this.isSleeping === sleeping) {
      if (sleeping) this.stopLoop();
      this.syncPageChrome();
      return;
    }
    this.isSleeping = sleeping;
    if (!this.host) return;
    if (sleeping) {
      this.host.classList.add('is-sleeping');
      this.hiddenSince = 0;
      this.stopLoop();
      this.cancelHostResize();
    } else {
      this.host.classList.remove('is-sleeping', 'is-sleeping-immediate');
      this.invalidate(true);
    }
    this.syncPageChrome();
  }

  private cancelHostResize(): void {
    if (this.hostResizeTimer) {
      clearTimeout(this.hostResizeTimer);
      this.hostResizeTimer = 0;
    }
  }

  private scheduleHostResizeToDocument(): void {
    this.cancelHostResize();
    this.hostResizeTimer = window.setTimeout(() => {
      this.hostResizeTimer = 0;
      if (
        this.mode !== 'fullscreen' &&
        this.mode !== 'off' &&
        this.host &&
        this.video &&
        !this.isSleeping
      ) {
        const videoRect = this.resizeHostToDocument();
        if (videoRect) this.applyCanvasPosition(videoRect, true);
      }
    }, HOST_RESIZE_DELAY);
  }

  /* ------------------------------ 视频绑定 ------------------------------ */

  private bindVideoEvents(): void {
    const video = this.video;
    if (!video) return;

    const onPlay = (): void => {
      if (this.isAllowed()) {
        this.needsForceDraw = true;
        this.startLoop();
      }
    };
    const onLoadedData = (): void => {
      this.diffusionNeedsReset = true;
      this.invalidate(true);
    };
    const onPause = (): void => {
      this.stopLoop();
      if (this.isAllowed() && !this.layoutDirty) this.drawSingleFrame(true);
    };
    const onSeeked = (): void => {
      this.diffusionNeedsReset = true;
      this.invalidate(true);
    };
    const onTimeUpdate = (): void => {
      // 自愈心跳：视频在播但循环意外断开时自动恢复
      if (this.isAllowed() && this.video && !this.video.paused && !this.rafId) this.startLoop();
    };
    const onMetadata = (): void => {
      this.diffusionNeedsReset = true;
      this.invalidate(true);
    };

    const listen = (type: string, handler: () => void): void => {
      video.addEventListener(type, handler);
      this.videoCleanups.push(() => video.removeEventListener(type, handler));
    };
    listen('play', onPlay);
    listen('playing', onPlay);
    listen('loadeddata', onLoadedData);
    listen('pause', onPause);
    listen('ended', onPause);
    listen('seeked', onSeeked);
    listen('timeupdate', onTimeUpdate);
    listen('loadedmetadata', onMetadata);
    listen('resize', onMetadata);

    if (typeof ResizeObserver !== 'undefined') {
      this.videoResizeObserver = new ResizeObserver(([entry]) => {
        if (!entry) return;
        if (!this.layout) {
          this.invalidate();
          return;
        }
        const { width, height } = entry.contentRect;
        if (
          Math.abs(width - this.layout.videoRectWidth) >= 0.5 ||
          Math.abs(height - this.layout.videoRectHeight) >= 0.5
        ) {
          this.invalidate(true);
        }
      });
      this.videoResizeObserver.observe(video);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.videoIntersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry || !this.video || !this.isAllowed()) return;
          // 休眠交给帧循环里的可见性判断（带短暂宽限），这里只负责滚回视口时唤醒
          if (entry.isIntersecting && this.isSleeping) {
            this.invalidate(true);
          }
        },
        { rootMargin: '50px' },
      );
      this.videoIntersectionObserver.observe(video);
    }
  }

  private unbindVideo(): void {
    for (const off of this.videoCleanups) off();
    this.videoCleanups = [];
    this.videoResizeObserver?.disconnect();
    this.videoResizeObserver = null;
    this.videoIntersectionObserver?.disconnect();
    this.videoIntersectionObserver = null;
    this.video = null;
    this.stopLoop();
    this.hasPainted = false;
    this.layout = null;
    this.layoutDirty = true;
    this.resetDiffusionField();
  }

  /* ------------------------------ 全屏舞台 ------------------------------ */

  private getFullscreenElement(): HTMLElement | null {
    const el =
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
    return el instanceof HTMLElement ? el : null;
  }

  private resolveFullscreenStage(): HTMLElement | null {
    const video = this.video;
    if (!video) return null;
    const fullscreenEl = this.getFullscreenElement();
    const playerEl =
      (video.closest('#movie_player') as HTMLElement | null) ??
      (document.getElementById('movie_player') as HTMLElement | null);

    if (fullscreenEl) {
      if (!fullscreenEl.contains(video)) return null;
      if (playerEl && fullscreenEl.contains(playerEl)) return playerEl;
      return fullscreenEl;
    }
    if (playerEl?.classList.contains('ytp-fullscreen')) return playerEl;
    return null;
  }

  private observeStage(stage: HTMLElement): void {
    if (this.observedStageElem === stage) return;
    this.stageResizeObserver?.disconnect();
    this.stageResizeObserver = null;
    this.observedStageElem = stage;
    if (typeof ResizeObserver !== 'undefined') {
      this.stageResizeObserver = new ResizeObserver(() => {
        if (this.mode === 'fullscreen') this.invalidate();
      });
      this.stageResizeObserver.observe(stage);
    }
  }

  private stopObservingStage(): void {
    this.stageResizeObserver?.disconnect();
    this.stageResizeObserver = null;
    this.observedStageElem = null;
  }

  private clearStagePassthrough(): void {
    if (this.stageVideoLayerElem) {
      this.stageVideoLayerElem.classList.remove(STAGE_VIDEO_LAYER_CLASS, STAGE_VIDEO_LAYER_STATIC_CLASS);
      this.stageVideoLayerElem = null;
    }
    for (const elem of this.stagePassthroughElems) {
      elem.classList.remove(STAGE_PASSTHROUGH_CLASS);
    }
    this.stagePassthroughElems = [];
  }

  private applyStagePassthrough(stage: HTMLElement): void {
    this.clearStagePassthrough();
    if (!this.video || !stage.contains(this.video)) return;
    let current: HTMLElement | null = this.video;
    let directChild: HTMLElement | null = null;
    while (current && current !== stage) {
      current.classList.add(STAGE_PASSTHROUGH_CLASS);
      this.stagePassthroughElems.push(current);
      directChild = current;
      current = current.parentElement;
    }
    if (directChild) {
      directChild.classList.add(STAGE_VIDEO_LAYER_CLASS);
      // 静态定位的包裹层需要补 relative，z-index 才能生效并压在光晕层上面
      if (window.getComputedStyle(directChild).position === 'static') {
        directChild.classList.add(STAGE_VIDEO_LAYER_STATIC_CLASS);
      }
      this.stageVideoLayerElem = directChild;
    }
  }

  private mountHostToStage(stage: HTMLElement): void {
    if (!this.host) return;
    if (this.stageElem === stage && this.host.parentElement === stage) {
      if (stage.firstChild !== this.host) stage.insertBefore(this.host, stage.firstChild);
      if (!this.stageVideoLayerElem?.isConnected) this.applyStagePassthrough(stage);
      return;
    }
    const resolvedPosition = window.getComputedStyle(stage).position;
    this.unmountHostFromStage(false, false);
    this.stageElem = stage;
    stage.classList.add(STAGE_CLASS);
    if (resolvedPosition === 'static') stage.classList.add(STAGE_RELATIVE_CLASS);
    this.applyStagePassthrough(stage);
    this.cancelHostResize();
    this.hostSized = false;
    this.host.classList.add(STAGE_HOST_CLASS);
    stage.insertBefore(this.host, stage.firstChild);
    this.observeStage(stage);
  }

  private unmountHostFromStage(reattachToBody: boolean, stopObservingStage = false): void {
    if (stopObservingStage) this.stopObservingStage();
    this.clearStagePassthrough();
    if (this.stageElem) {
      this.stageElem.classList.remove(STAGE_CLASS, STAGE_RELATIVE_CLASS);
      this.stageElem = null;
    }
    if (!this.host) return;
    this.host.classList.remove(STAGE_HOST_CLASS);
    if (reattachToBody && document.body && this.host.parentElement !== document.body) {
      this.host.style.position = 'absolute';
      this.host.style.width = '100%';
      this.host.style.height = '0';
      this.hostSized = false;
      document.body.insertBefore(this.host, document.body.firstChild);
    }
  }

  /* ------------------------------ 布局 ------------------------------ */

  private isVideoVisible(r: DOMRect): boolean {
    const BUFFER = 50;
    return (
      r.width >= 160 &&
      r.height >= 90 &&
      r.bottom > -BUFFER &&
      r.top < window.innerHeight + BUFFER &&
      r.right > -BUFFER &&
      r.left < window.innerWidth + BUFFER
    );
  }

  private resizeHostToDocument(): DOMRect | null {
    const host = this.host;
    if (!host) return null;
    host.style.height = '0px';
    const height = Math.max(document.documentElement.scrollHeight, window.innerHeight);
    const hostRect = host.getBoundingClientRect();
    const videoRect = this.video ? this.video.getBoundingClientRect() : null;
    this.hostDocumentLeft = hostRect.left + window.scrollX;
    this.hostDocumentTop = hostRect.top + window.scrollY;
    host.style.height = `${height}px`;
    this.hostSized = true;
    return videoRect;
  }

  private applyCanvasPosition(r: DOMRect, force: boolean): void {
    const layout = this.layout;
    const canvas = this.canvas;
    if (!layout || !canvas) return;

    const documentContentLeft = r.left + layout.contentOffsetX + window.scrollX;
    const documentContentTop = r.top + layout.contentOffsetY + window.scrollY;

    if (
      !force &&
      Math.abs(layout.documentContentLeft - documentContentLeft) < 0.5 &&
      Math.abs(layout.documentContentTop - documentContentTop) < 0.5
    ) {
      return;
    }

    canvas.style.left = `${documentContentLeft - layout.marginX - this.hostDocumentLeft}px`;
    canvas.style.top = `${documentContentTop - layout.marginY - this.hostDocumentTop}px`;
    layout.documentContentLeft = documentContentLeft;
    layout.documentContentTop = documentContentTop;
  }

  private updateLayout(): void {
    this.layoutDirty = false;
    if (!this.video || !this.canvas || !this.host || this.mode === 'off') return;
    if (!this.isEffectivelyEnabled()) {
      this.setSleeping(true);
      return;
    }
    if (this.mode === 'fullscreen') {
      this.updateFullscreenLayout();
      return;
    }

    if (this.stageElem || this.observedStageElem) this.unmountHostFromStage(true, true);

    const r = this.video.getBoundingClientRect();
    if (!this.isVideoVisible(r)) {
      // 已经画过一帧时，短暂不可见（页面加载中的布局过渡）不立刻休眠，避免页面闪白
      if (!this.hasPainted) this.setSleeping(true);
      return;
    }
    this.hiddenSince = 0;

    const videoObjectFit = window.getComputedStyle(this.video).objectFit;
    this.videoObjectFit = videoObjectFit;
    const layoutSize =
      this.video.clientWidth > 0 && this.video.clientHeight > 0
        ? { width: this.video.clientWidth, height: this.video.clientHeight }
        : undefined;
    const content = contentRect(
      { left: r.left, top: r.top, width: r.width, height: r.height },
      this.video.videoWidth,
      this.video.videoHeight,
      videoObjectFit,
      layoutSize,
    );

    const glowBlur = this.usesDiffusion() ? 0 : this.options.blur;
    const effectiveSpread = this.getEffectiveSpread();
    const glow = glowGeometry(
      content,
      { width: window.innerWidth, height: window.innerHeight },
      effectiveSpread,
      glowBlur,
      this.mode,
    );
    const visualBlur = this.usesDiffusion() ? 0 : glow.blur;
    const signature = [
      Math.round(r.width * 10),
      Math.round(r.height * 10),
      Math.round(content.left),
      Math.round(content.width * 10),
      Math.round(content.height * 10),
      this.video.videoWidth,
      this.video.videoHeight,
      videoObjectFit,
      this.mode,
      this.options.diffusion,
      this.options.diffusionQuality,
      effectiveSpread,
      glowBlur,
      window.innerWidth,
      window.innerHeight,
      this.usesDiffusion() ? 1 : 0,
    ].join(':');

    if (this.layout?.signature === signature) {
      const freshRect = !this.hostSized ? this.resizeHostToDocument() : null;
      this.applyCanvasPosition(freshRect ?? r, true);
      this.wakeAfterLayout();
      return;
    }

    let finalRect = r;
    if (!this.hostSized) finalRect = this.resizeHostToDocument() ?? r;
    else this.scheduleHostResizeToDocument();

    const contentOffsetX = content.left - r.left;
    const contentOffsetY = content.top - r.top;
    this.layout = {
      signature,
      contentWidth: content.width,
      contentHeight: content.height,
      contentOffsetX,
      contentOffsetY,
      marginX: glow.marginX,
      marginY: glow.marginY,
      glowWidth: glow.width,
      glowHeight: glow.height,
      visualBlur,
      videoRectWidth: r.width,
      videoRectHeight: r.height,
      documentContentLeft: finalRect.left + contentOffsetX + window.scrollX,
      documentContentTop: finalRect.top + contentOffsetY + window.scrollY,
      openBoundary: false,
      fullscreenBleed: 0,
      stageWidth: 0,
      stageHeight: 0,
    };

    this.canvas.style.width = `${glow.width}px`;
    this.canvas.style.height = `${glow.height}px`;
    this.applyCanvasStyles(visualBlur);
    this.updateDiffusionLayout();
    this.applyCanvasPosition(finalRect, true);
    this.needsForceDraw = true;
    this.wakeAfterLayout();
  }

  private updateFullscreenLayout(): void {
    const video = this.video;
    if (!video || !this.canvas || !this.host) return;

    const stage = this.resolveFullscreenStage();
    if (!stage) {
      this.unmountHostFromStage(true, true);
      this.setSleeping(true);
      return;
    }
    this.observeStage(stage);

    const stageRect = stage.getBoundingClientRect();
    const r = video.getBoundingClientRect();
    if (!this.isVideoVisible(r)) {
      this.setSleeping(true);
      return;
    }
    if (stageRect.width < 160 || stageRect.height < 90 || r.width < 160 || r.height < 90) {
      this.unmountHostFromStage(true, false);
      this.setSleeping(true);
      return;
    }

    const videoObjectFit = window.getComputedStyle(video).objectFit;
    this.videoObjectFit = videoObjectFit;
    const layoutSize =
      video.clientWidth > 0 && video.clientHeight > 0
        ? { width: video.clientWidth, height: video.clientHeight }
        : undefined;
    const content = contentRect(
      { left: r.left, top: r.top, width: r.width, height: r.height },
      video.videoWidth,
      video.videoHeight,
      videoObjectFit,
      layoutSize,
    );

    const margins = letterboxMargins(
      { left: stageRect.left, top: stageRect.top, width: stageRect.width, height: stageRect.height },
      content,
    );
    if (margins.max < FULLSCREEN_LETTERBOX_MIN_PX) {
      this.unmountHostFromStage(true, false);
      this.setSleeping(true);
      return;
    }

    const visibleLeft = Math.max(stageRect.left, content.left);
    const visibleTop = Math.max(stageRect.top, content.top);
    const visibleRight = Math.min(stageRect.right, content.left + content.width);
    const visibleBottom = Math.min(stageRect.bottom, content.top + content.height);
    const visibleWidth = Math.max(0, visibleRight - visibleLeft);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    if (visibleWidth < 2 || visibleHeight < 2) {
      this.unmountHostFromStage(true, false);
      this.setSleeping(true);
      return;
    }

    this.mountHostToStage(stage);

    const usesDiffusion = this.usesDiffusion();
    const glowBlur = usesDiffusion ? 0 : this.options.blur;
    const effectiveSpread = this.getEffectiveSpread();

    let marginX: number;
    let marginY: number;
    let glowWidth: number;
    let glowHeight: number;
    let visualBlur: number;
    let stageCanvasLeft = 0;
    let stageCanvasTop = 0;
    let layoutContentWidth: number;
    let layoutContentHeight: number;
    let fullscreenBleed = 0;

    if (usesDiffusion) {
      marginX = visibleLeft - stageRect.left;
      marginY = visibleTop - stageRect.top;
      layoutContentWidth = visibleWidth;
      layoutContentHeight = visibleHeight;
      glowWidth = stageRect.width;
      glowHeight = stageRect.height;
      visualBlur = 0;
    } else {
      visualBlur = Math.max(10, glowBlur);
      fullscreenBleed = Math.ceil(visualBlur * 2.5);
      marginX = content.left - stageRect.left + fullscreenBleed;
      marginY = content.top - stageRect.top + fullscreenBleed;
      layoutContentWidth = content.width;
      layoutContentHeight = content.height;
      glowWidth = stageRect.width + 2 * fullscreenBleed;
      glowHeight = stageRect.height + 2 * fullscreenBleed;
      stageCanvasLeft = -fullscreenBleed;
      stageCanvasTop = -fullscreenBleed;
    }

    const signature = [
      'fs',
      Math.round(stageRect.width * 10),
      Math.round(stageRect.height * 10),
      Math.round((content.left - stageRect.left) * 10),
      Math.round((content.top - stageRect.top) * 10),
      Math.round(content.width * 10),
      Math.round(content.height * 10),
      video.videoWidth,
      video.videoHeight,
      videoObjectFit,
      this.options.diffusion,
      this.options.diffusionQuality,
      effectiveSpread,
      glowBlur,
      usesDiffusion ? 1 : 0,
    ].join(':');

    if (this.layout?.signature === signature) {
      this.canvas.style.left = `${stageCanvasLeft}px`;
      this.canvas.style.top = `${stageCanvasTop}px`;
      this.wakeAfterLayout();
      return;
    }

    this.layout = {
      signature,
      contentWidth: layoutContentWidth,
      contentHeight: layoutContentHeight,
      contentOffsetX: content.left - r.left,
      contentOffsetY: content.top - r.top,
      marginX,
      marginY,
      glowWidth,
      glowHeight,
      visualBlur,
      videoRectWidth: r.width,
      videoRectHeight: r.height,
      documentContentLeft: 0,
      documentContentTop: 0,
      openBoundary: usesDiffusion,
      fullscreenBleed,
      stageWidth: stageRect.width,
      stageHeight: stageRect.height,
    };

    this.canvas.style.left = `${stageCanvasLeft}px`;
    this.canvas.style.top = `${stageCanvasTop}px`;
    this.canvas.style.width = `${glowWidth}px`;
    this.canvas.style.height = `${glowHeight}px`;
    this.applyCanvasStyles(visualBlur);
    this.updateDiffusionLayout();
    this.needsForceDraw = true;
    this.wakeAfterLayout();
  }

  /** 每帧绘制前同步位置 / 尺寸；返回 false 表示本帧不应绘制 */
  private syncBeforeFrame(): boolean {
    const video = this.video;
    if (!video) return false;

    if (this.mode === 'fullscreen') {
      const stage = this.resolveFullscreenStage();
      if (!stage) return false;
      const r = video.getBoundingClientRect();
      if (!this.isVideoVisible(r)) {
        this.setSleeping(true);
        return false;
      }
      const layout = this.layout;
      if (!layout || layout.stageWidth === 0) {
        this.invalidate(true);
        return false;
      }
      const stageRect = stage.getBoundingClientRect();
      if (
        Math.abs(r.width - layout.videoRectWidth) >= 0.5 ||
        Math.abs(r.height - layout.videoRectHeight) >= 0.5 ||
        Math.abs(stageRect.width - layout.stageWidth) >= 0.5 ||
        Math.abs(stageRect.height - layout.stageHeight) >= 0.5
      ) {
        this.invalidate(true);
        return false;
      }
      return true;
    }

    const r = video.getBoundingClientRect();
    if (!this.isVideoVisible(r)) {
      const now = performance.now();
      if (!this.hasPainted) {
        this.setSleeping(true);
        return false;
      }
      // 画面暂时不可见时给约 700ms 宽限，持续不可见才休眠隐藏（滚出视口 / 切走）
      if (!this.hiddenSince) this.hiddenSince = now;
      if (now - this.hiddenSince >= 700) {
        this.setSleeping(true);
        return false;
      }
      return false;
    }
    this.hiddenSince = 0;
    if (this.isSleeping) {
      this.invalidate(true);
      return false;
    }
    const layout = this.layout;
    if (!layout) {
      this.invalidate();
      return false;
    }
    if (
      Math.abs(r.width - layout.videoRectWidth) >= 0.5 ||
      Math.abs(r.height - layout.videoRectHeight) >= 0.5
    ) {
      this.invalidate(true);
      return false;
    }
    const documentContentLeft = r.left + layout.contentOffsetX + window.scrollX;
    const documentContentTop = r.top + layout.contentOffsetY + window.scrollY;
    if (
      Math.abs(documentContentLeft - layout.documentContentLeft) >= 0.5 ||
      Math.abs(documentContentTop - layout.documentContentTop) >= 0.5
    ) {
      this.applyCanvasPosition(r, true);
    }

    // 评论区等异步内容撑高页面后，宿主裁剪高度需要跟上，否则底部光晕会被裁掉
    const now = performance.now();
    if (now - this.lastHostMeasure > 2000 && this.host) {
      this.lastHostMeasure = now;
      const expected = Math.max(document.documentElement.scrollHeight, window.innerHeight);
      if (Math.abs(expected - this.host.offsetHeight) > 2) {
        const rect = this.resizeHostToDocument();
        if (rect) this.applyCanvasPosition(rect, true);
      }
    }
    return true;
  }

  /* ------------------------------ 帧循环 ------------------------------ */

  private startLoop(): void {
    if (this.rafId || !this.isAllowed()) return;
    const frameInterval = 1000 / clamp(this.options.fps, 8, 60);
    let nextAt = 0;

    const tick = (now: number): void => {
      this.rafId = 0;
      if (!this.isAllowed() || !this.video || this.video.paused) return;

      if (this.layoutDirty) this.updateLayout();
      if (!this.isAllowed() || !this.video || this.video.paused || this.layoutDirty) return;

      if (nextAt === 0) nextAt = now;
      if (now >= nextAt - 1) {
        nextAt = Math.max(nextAt + frameInterval, now - frameInterval);
        const force = this.needsForceDraw || !this.hasPainted;
        if (this.syncBeforeFrame()) {
          this.drawSingleFrame(force, now);
          this.needsForceDraw = false;
        }
        // 滚出视口 / 休眠时停掉循环，等 IntersectionObserver 唤醒
        if (this.isSleeping) return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  /* ------------------------------ 绘制 ------------------------------ */

  private drawSingleFrame(force = false, frameTime?: number): void {
    const video = this.video;
    if (!video || !this.ctx || video.readyState < 2 || !video.videoWidth) return;

    const now = frameTime ?? performance.now();
    const dt = this.lastDrawTime ? Math.min(500, now - this.lastDrawTime) : 1000;
    const isInitialPaint = !this.hasPainted;
    const blend = isInitialPaint || force ? 1 : blendAlpha(dt, this.options.smoothing);

    if (this.usesDiffusion()) {
      try {
        if (this.drawDiffusionFrame(force, blend, isInitialPaint)) {
          this.hasPainted = true;
          this.host?.classList.remove('is-pending');
          this.lastDrawTime = now;
          this.syncPageChrome();
        }
        // 扩散场暂不可用时跳过本帧：此时画布没有模糊滤镜，不能直接画清晰视频
        return;
      } catch {
        // 跨域污染或求解异常时退回高斯路径，避免整块环境光消失
        this.enableDiffusionFallback();
      }
    }

    if (this.mode === 'fullscreen') {
      try {
        this.drawFullscreenGaussianFrame(force, blend, now);
        this.syncPageChrome();
      } catch {
        // 忽略跨域或未就绪异常
      }
      return;
    }

    try {
      const sw = video.videoWidth || 16;
      const sh = video.videoHeight || 9;
      const targetHeight = Math.max(32, Math.min(256, Math.round((SAMPLE_WIDTH * sh) / sw)));
      let gaussianForce = force;

      if (this.canvas && this.canvas.width !== SAMPLE_WIDTH) {
        this.canvas.width = SAMPLE_WIDTH;
        this.canvas.height = SAMPLE_HEIGHT;
        this.hasPainted = false;
        gaussianForce = true;
      }
      if (this.canvas && this.canvas.height !== targetHeight) {
        this.canvas.height = targetHeight;
        this.hasPainted = false;
        gaussianForce = true;
      }
      if (!this.hasPainted) gaussianForce = true;

      // 用半透明重绘实现帧间指数平滑：新画面按 blend 比例叠在上一帧上
      this.ctx.globalAlpha = gaussianForce ? 1 : blend;
      this.ctx.drawImage(video, 0, 0, SAMPLE_WIDTH, targetHeight);
      this.hasPainted = true;
      this.host?.classList.remove('is-pending');
      this.lastDrawTime = now;
      this.syncPageChrome();
    } catch {
      // 忽略跨域或未就绪异常
    }
  }

  private ensureSourceCanvas(
    width: number,
    height: number,
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
    if (!this.sourceCanvas) {
      this.sourceCanvas = document.createElement('canvas');
      this.sourceCtx = this.sourceCanvas.getContext('2d', {
        alpha: false,
        willReadFrequently: true,
      });
    }
    const canvas = this.sourceCanvas;
    const ctx = this.sourceCtx;
    if (!ctx) return null;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    return { canvas, ctx };
  }

  private getVideoSourceRect(
    video: HTMLVideoElement,
    targetWidth: number,
    targetHeight: number,
  ): { sx: number; sy: number; sw: number; sh: number } {
    let sx = 0;
    let sy = 0;
    let sw = video.videoWidth;
    let sh = video.videoHeight;
    if (this.videoObjectFit === 'cover' && targetWidth > 0 && targetHeight > 0) {
      const scale = Math.max(targetWidth / sw, targetHeight / sh);
      const cropWidth = targetWidth / scale;
      const cropHeight = targetHeight / scale;
      sx = (sw - cropWidth) / 2;
      sy = (sh - cropHeight) / 2;
      sw = cropWidth;
      sh = cropHeight;
    }
    return { sx, sy, sw, sh };
  }

  /** 全屏高斯：按 1:1 舞台坐标绘制视频主体，并用视频最外侧约 1.5% 边缘带延展填满黑边 */
  private drawFullscreenGaussianFrame(force: boolean, blend: number, now: number): void {
    const video = this.video;
    const canvas = this.canvas;
    const ctx = this.ctx;
    const layout = this.layout;
    if (!video || !canvas || !ctx || !layout || layout.glowWidth <= 0 || layout.glowHeight <= 0) return;

    const scale = SAMPLE_WIDTH / Math.max(layout.glowWidth, layout.glowHeight);
    const cw = Math.max(32, Math.min(SAMPLE_WIDTH, Math.round(layout.glowWidth * scale)));
    const ch = Math.max(32, Math.min(SAMPLE_WIDTH, Math.round(layout.glowHeight * scale)));
    let gaussianForce = force;

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      this.hasPainted = false;
      gaussianForce = true;
    }
    if (!this.hasPainted) gaussianForce = true;

    const sourceSurface = this.ensureSourceCanvas(cw, ch);
    if (!sourceSurface) return;
    const { canvas: sourceCanvas, ctx: sourceCtx } = sourceSurface;

    const dx = (layout.marginX / layout.glowWidth) * cw;
    const dy = (layout.marginY / layout.glowHeight) * ch;
    const dw = (layout.contentWidth / layout.glowWidth) * cw;
    const dh = (layout.contentHeight / layout.glowHeight) * ch;
    if (dw <= 0 || dh <= 0) return;

    const { sx, sy, sw, sh } = this.getVideoSourceRect(video, layout.contentWidth, layout.contentHeight);
    const insetX = Math.min(4, Math.floor(sw * 0.002));
    const insetY = Math.min(4, Math.floor(sh * 0.002));
    const stripX = Math.max(1, Math.min(sw - insetX, Math.round(sw * 0.015)));
    const stripY = Math.max(1, Math.min(sh - insetY, Math.round(sh * 0.015)));
    const leftStripX = sx + insetX;
    const rightStripX = Math.max(sx, sx + sw - insetX - stripX);
    const topStripY = sy + insetY;
    const bottomStripY = Math.max(sy, sy + sh - insetY - stripY);

    const leftEdge = Math.max(0, Math.min(cw, Math.ceil(dx)));
    const rightEdge = Math.max(0, Math.min(cw, Math.floor(dx + dw)));
    const topEdge = Math.max(0, Math.min(ch, Math.ceil(dy)));
    const bottomEdge = Math.max(0, Math.min(ch, Math.floor(dy + dh)));
    const rightWidth = cw - rightEdge;
    const bottomHeight = ch - bottomEdge;

    sourceCtx.fillStyle = '#000';
    sourceCtx.fillRect(0, 0, cw, ch);
    sourceCtx.imageSmoothingEnabled = true;
    sourceCtx.imageSmoothingQuality = 'low';

    if (leftEdge > 0 && topEdge > 0) {
      sourceCtx.drawImage(video, leftStripX, topStripY, stripX, stripY, 0, 0, leftEdge, topEdge);
    }
    if (rightWidth > 0 && topEdge > 0) {
      sourceCtx.drawImage(video, rightStripX, topStripY, stripX, stripY, rightEdge, 0, rightWidth, topEdge);
    }
    if (leftEdge > 0 && bottomHeight > 0) {
      sourceCtx.drawImage(video, leftStripX, bottomStripY, stripX, stripY, 0, bottomEdge, leftEdge, bottomHeight);
    }
    if (rightWidth > 0 && bottomHeight > 0) {
      sourceCtx.drawImage(
        video,
        rightStripX,
        bottomStripY,
        stripX,
        stripY,
        rightEdge,
        bottomEdge,
        rightWidth,
        bottomHeight,
      );
    }
    if (leftEdge > 0) sourceCtx.drawImage(video, leftStripX, sy, stripX, sh, 0, dy, leftEdge, dh);
    if (rightWidth > 0) sourceCtx.drawImage(video, rightStripX, sy, stripX, sh, rightEdge, dy, rightWidth, dh);
    if (topEdge > 0) sourceCtx.drawImage(video, sx, topStripY, sw, stripY, dx, 0, dw, topEdge);
    if (bottomHeight > 0) {
      sourceCtx.drawImage(video, sx, bottomStripY, sw, stripY, dx, bottomEdge, dw, bottomHeight);
    }
    sourceCtx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);

    // spread < 100% 时从视频边缘向屏幕外缘平滑压暗，紧贴视频一侧保持满亮度衔接
    if (this.options.spread < 100) {
      const darkness = Math.min(1, Math.max(0, (100 - this.options.spread) / 100));
      const stageLeftPx = (layout.fullscreenBleed / layout.glowWidth) * cw;
      const stageRightPx = cw - stageLeftPx;
      const stageTopPx = (layout.fullscreenBleed / layout.glowHeight) * ch;
      const stageBottomPx = ch - stageTopPx;

      if (dx > stageLeftPx + 0.5) {
        const grad = sourceCtx.createLinearGradient(dx, 0, stageLeftPx, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${darkness})`);
        sourceCtx.fillStyle = grad;
        sourceCtx.fillRect(0, 0, dx, ch);
      }
      if (dx + dw < stageRightPx - 0.5) {
        const grad = sourceCtx.createLinearGradient(dx + dw, 0, stageRightPx, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${darkness})`);
        sourceCtx.fillStyle = grad;
        sourceCtx.fillRect(dx + dw, 0, cw - (dx + dw), ch);
      }
      if (dy > stageTopPx + 0.5) {
        const grad = sourceCtx.createLinearGradient(0, dy, 0, stageTopPx);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${darkness})`);
        sourceCtx.fillStyle = grad;
        sourceCtx.fillRect(0, 0, cw, dy);
      }
      if (dy + dh < stageBottomPx - 0.5) {
        const grad = sourceCtx.createLinearGradient(0, dy + dh, 0, stageBottomPx);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${darkness})`);
        sourceCtx.fillStyle = grad;
        sourceCtx.fillRect(0, dy + dh, cw, ch - (dy + dh));
      }
    }

    ctx.globalAlpha = gaussianForce ? 1 : blend;
    ctx.drawImage(sourceCanvas, 0, 0, cw, ch);
    this.hasPainted = true;
    this.host?.classList.remove('is-pending');
    this.lastDrawTime = now;
  }

  /* ------------------------------ 泊松扩散 ------------------------------ */

  private resetDiffusionField(): void {
    this.diffusionField = null;
    this.diffusionLayout = null;
    this.diffusionKey = '';
    this.diffusionNeedsReset = true;
  }

  private enableDiffusionFallback(): void {
    this.diffusionFallback = true;
    this.resetDiffusionField();
    this.applyCanvasStyles(this.options.blur);
    this.invalidate(true);
  }

  private updateDiffusionLayout(): void {
    if (!this.usesDiffusion() || !this.layout) {
      this.diffusionLayout = null;
      return;
    }
    const layout = this.createDiffusionLayout(this.layout);
    this.diffusionLayout = layout;
    if (layout && layout.key !== this.diffusionKey) this.needsForceDraw = true;
  }

  private createDiffusionLayout(layout: EngineLayout): DiffusionLayout | null {
    const glowWidth = layout.glowWidth;
    const glowHeight = layout.glowHeight;
    if (glowWidth <= 0 || glowHeight <= 0 || layout.contentWidth <= 0 || layout.contentHeight <= 0) {
      return null;
    }

    const target =
      DIFFUSION_QUALITY_RESOLUTIONS[this.options.diffusionQuality] ??
      DIFFUSION_QUALITY_RESOLUTIONS.medium;
    const scale = Math.min(target.width / glowWidth, target.height / glowHeight);
    const width = Math.max(MIN_DIFFUSION_SIZE, Math.min(target.width, Math.round(glowWidth * scale)));
    const height = Math.max(MIN_DIFFUSION_SIZE, Math.min(target.height, Math.round(glowHeight * scale)));
    const clampX = (value: number): number => Math.max(0, Math.min(width, value));
    const clampY = (value: number): number => Math.max(0, Math.min(height, value));
    const innerLeft = clampX((layout.marginX / glowWidth) * width);
    const innerTop = clampY((layout.marginY / glowHeight) * height);
    const innerRight = clampX(((layout.marginX + layout.contentWidth) / glowWidth) * width);
    const innerBottom = clampY(((layout.marginY + layout.contentHeight) / glowHeight) * height);
    if (innerRight - innerLeft < 2 || innerBottom - innerTop < 2) return null;

    const cellWidth = glowWidth / width;
    const cellHeight = glowHeight / height;
    const openBoundary = layout.openBoundary;
    const key = `${width}x${height}:${Math.round(innerLeft * 16)}:${Math.round(innerTop * 16)}:${Math.round(innerRight * 16)}:${Math.round(innerBottom * 16)}:${Math.round(cellWidth * 10)}:${Math.round(cellHeight * 10)}:${openBoundary ? 1 : 0}`;
    return {
      key,
      geometry: {
        width,
        height,
        innerLeft,
        innerTop,
        innerRight,
        innerBottom,
        cellWidth,
        cellHeight,
        openBoundary,
      },
    };
  }

  private getDiffusionDecayLength(geometry: DiffusionFieldGeometry): number {
    const decaySpeed = Math.max(0, Math.min(100, this.options.diffusionDecay));
    if (decaySpeed <= 0) return 0;

    const left = geometry.innerLeft * geometry.cellWidth;
    const top = geometry.innerTop * geometry.cellHeight;
    const right = (geometry.width - geometry.innerRight) * geometry.cellWidth;
    const bottom = (geometry.height - geometry.innerBottom) * geometry.cellHeight;
    let margin: number;
    if (geometry.openBoundary) {
      const activeMargins = [left, top, right, bottom].filter(
        (value) => value >= FULLSCREEN_LETTERBOX_MIN_PX,
      );
      margin =
        activeMargins.length > 0 ? Math.min(...activeMargins) : Math.max(1, left, top, right, bottom);
    } else {
      margin = Math.max(1, Math.min(left, top, right, bottom));
    }
    const minimumDecay = Math.min(geometry.cellWidth, geometry.cellHeight) * 4;
    const base = Math.max(12, minimumDecay, margin * 0.5);
    const decayFactor = decaySpeed / 100;
    return base / (0.25 + 0.75 * decayFactor);
  }

  private prepareDiffusionSource(geometry: DiffusionFieldGeometry): ImageData | null {
    const video = this.video;
    if (!video || !video.videoWidth || !video.videoHeight) return null;

    const innerWidth = geometry.innerRight - geometry.innerLeft;
    const innerHeight = geometry.innerBottom - geometry.innerTop;
    if (innerWidth <= 0 || innerHeight <= 0) return null;

    const sourceSurface = this.ensureSourceCanvas(geometry.width, geometry.height);
    if (!sourceSurface) return null;
    const { ctx } = sourceSurface;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, geometry.width, geometry.height);

    const leftPixel = Math.max(0, Math.min(geometry.width - 1, Math.ceil(geometry.innerLeft - 0.5)));
    const rightPixel = Math.max(
      leftPixel + 1,
      Math.min(geometry.width, Math.ceil(geometry.innerRight - 0.5)),
    );
    const topPixel = Math.max(0, Math.min(geometry.height - 1, Math.ceil(geometry.innerTop - 0.5)));
    const bottomPixel = Math.max(
      topPixel + 1,
      Math.min(geometry.height, Math.ceil(geometry.innerBottom - 0.5)),
    );

    const { sx, sy, sw, sh } = this.getVideoSourceRect(video, innerWidth, innerHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(
      video,
      sx,
      sy,
      sw,
      sh,
      leftPixel,
      topPixel,
      rightPixel - leftPixel,
      bottomPixel - topPixel,
    );
    return ctx.getImageData(0, 0, geometry.width, geometry.height);
  }

  private drawDiffusionFrame(force: boolean, blend: number, isInitialPaint = false): boolean {
    const layout = this.diffusionLayout;
    const canvas = this.canvas;
    const ctx = this.ctx;
    if (!layout || !canvas || !ctx || this.options.diffusion === 'gaussian') return false;

    const source = this.prepareDiffusionSource(layout.geometry);
    if (!source) return false;

    let field = this.diffusionField;
    if (!field || this.diffusionKey !== layout.key) {
      field = new AmbientDiffusionField(layout.geometry);
      if (!field.hasFixedPixels) return false;
      this.diffusionField = field;
      this.diffusionKey = layout.key;
      this.diffusionNeedsReset = true;
    }

    if (this.diffusionNeedsReset) {
      field.reset(source.data);
      this.diffusionNeedsReset = false;
    }

    const configuredIterations = this.getConfiguredIterations();
    const iterations = isInitialPaint
      ? Math.max(DIFFUSION_INITIAL_ITERATIONS, configuredIterations)
      : this.diffusionIterations;
    const started = performance.now();
    const imageData = field.render(
      source.data,
      this.getDiffusionDecayLength(layout.geometry),
      blend,
      force,
      iterations,
      this.options.diffusionFeather,
    );
    const elapsed = performance.now() - started;
    if (elapsed > 8 && this.diffusionIterations > DIFFUSION_MIN_ITERATIONS) {
      this.diffusionIterations = Math.max(DIFFUSION_MIN_ITERATIONS, this.diffusionIterations - 2);
    } else if (elapsed < 4 && this.diffusionIterations < configuredIterations) {
      this.diffusionIterations += 1;
    }

    if (canvas.width !== field.width) canvas.width = field.width;
    if (canvas.height !== field.height) canvas.height = field.height;
    ctx.putImageData(imageData, 0, 0);
    return true;
  }
}
