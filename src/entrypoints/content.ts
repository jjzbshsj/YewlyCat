import { BASE_CSS } from '@/lib/base-style';
import { bridgeLatency, call, isBridgeReady, waitReady } from '@/lib/bridge';
import { clearWatched } from '@/lib/db';
import { MESSAGE, type DiagnosticReport, type ModuleDiagnostic } from '@/lib/diagnostics';
import { injectStyle } from '@/lib/dom';
import { createLogger, setDebug } from '@/lib/log';
import { onNavigate, startNavigationWatch, type NavEvent } from '@/lib/navigate';
import { selectorStats } from '@/lib/selectors';
import { DEFAULT_SETTINGS, normalizeSettings, type ModuleKey, type Settings } from '@/lib/settings';
import { getSettings, onSettingsChanged } from '@/lib/storage';
import { MODULE_DEFS } from '@/modules/registry';
import type { ModuleContext, ModuleDef, YcModule } from '@/modules/types';

const log = createLogger('content');

let settings: Settings = normalizeSettings(DEFAULT_SETTINGS);
let active: Array<{ id: string; instance: YcModule; diag: ModuleDiagnostic }> = [];
let diagnostics: ModuleDiagnostic[] = [];
let lastNav: NavEvent | null = null;
let queue: Promise<void> = Promise.resolve();
let fingerprintCache = '';

/** 串行执行导航/配置变更，避免两次初始化互相踩踏 */
function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch((error) => log.error('任务执行失败', error));
}

/** 指纹排除"用户行为数据"（倍速记忆），避免每次改倍速都重载全部模块 */
function fingerprint(value: Settings): string {
  const clone = structuredClone(value);
  clone.player.speedMemory.lastSpeed = 0;
  clone.player.speedMemory.channelSpeeds = {};
  clone.advanced.debug = false;
  return JSON.stringify(clone);
}

function decide(def: ModuleDef): { run: boolean; reason?: string } {
  if (def.pages && lastNav && !def.pages.includes(lastNav.page)) {
    return { run: false, reason: `页面不适用（${lastNav.page}）` };
  }
  if (def.scope !== 'core' && !settings.modules[def.scope as ModuleKey]) {
    return { run: false, reason: '模块已整体关闭' };
  }
  if (!def.enabled(settings)) {
    return { run: false, reason: '功能开关已关闭' };
  }
  return { run: true };
}

async function destroyModules(): Promise<void> {
  const snapshot = active;
  active = [];
  for (const item of [...snapshot].reverse()) {
    try {
      await item.instance.destroy();
    } catch (error) {
      log.warn(`${item.id} 销毁失败`, error);
    }
  }
}

async function reinit(nav: NavEvent): Promise<void> {
  lastNav = nav;
  await destroyModules();
  diagnostics = [];

  for (const def of MODULE_DEFS) {
    const decision = decide(def);
    if (!decision.run) {
      diagnostics.push({
        id: def.id,
        label: def.label,
        scope: def.scope,
        state: 'skipped',
        ms: 0,
        note: decision.reason,
      });
      continue;
    }

    const diag: ModuleDiagnostic = { id: def.id, label: def.label, scope: def.scope, state: 'running', ms: 0 };
    diagnostics.push(diag);

    const ctx: ModuleContext = {
      settings,
      page: nav.page,
      url: nav.url,
      log: createLogger(def.id),
      setNote: (note: string) => {
        diag.note = note;
      },
    };

    const started = performance.now();
    try {
      const instance = def.create();
      await instance.init(ctx);
      diag.ms = Math.round(performance.now() - started);
      active.push({ id: def.id, instance, diag });
    } catch (error) {
      diag.state = 'error';
      diag.error = (error as Error).message;
      diag.ms = Math.round(performance.now() - started);
      log.warn(`${def.id} 初始化失败`, error);
    }
  }

  log.debug('初始化完成', nav.href, diagnostics);
}

async function buildReport(): Promise<DiagnosticReport> {
  let player: DiagnosticReport['player'] = null;
  if (isBridgeReady()) {
    try {
      const state = await call<{
        videoId?: string;
        rate?: number;
        volume?: number;
        drm?: boolean;
      }>('player.getState', {}, 1500);
      player = {
        videoId: state?.videoId,
        rate: state?.rate,
        volume: state?.volume,
        drm: state?.drm,
      };
    } catch {
      player = null;
    }
  }

  return {
    href: location.href,
    page: lastNav?.page ?? 'other',
    at: Date.now(),
    modules: diagnostics,
    bridge: {
      ready: isBridgeReady(),
      latencyMs: bridgeLatency(),
    },
    selectors: selectorStats(),
    settingsVersion: settings.schemaVersion,
    player,
  };
}

function registerMessageHandler(): void {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const type = (message as { type?: string } | undefined)?.type;
    if (type === MESSAGE.collectDiagnostics) {
      void buildReport()
        .then((report) => sendResponse(report))
        .catch(() => sendResponse(null));
      return true;
    }
    if (type === MESSAGE.clearWatched) {
      void clearWatched()
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    return false;
  });
}

function start(): void {
  injectStyle('yc-base-style', BASE_CSS);
  registerMessageHandler();

  onNavigate((nav) => enqueue(() => reinit(nav)));

  onSettingsChanged((next) => {
    const nextFingerprint = fingerprint(next);
    const changed = nextFingerprint !== fingerprintCache;
    settings = next;
    setDebug(next.advanced.debug);
    if (!changed || !lastNav) return;
    fingerprintCache = nextFingerprint;
    enqueue(() => reinit(lastNav as NavEvent));
  });

  void getSettings().then((loaded) => {
    settings = loaded;
    setDebug(loaded.advanced.debug);
    fingerprintCache = fingerprint(loaded);
    // 提前握手，让桥在首个视频开始前就绪
    void waitReady(6000).then((ok) => log.debug('bridge ready:', ok));
    startNavigationWatch();
  });
}

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  main() {
    start();
  },
});
