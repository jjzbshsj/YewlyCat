import { onBridgeEvent, waitReady } from '@/lib/bridge';
import { getCardVideoId } from '@/lib/card';
import { getWatchedMany, saveWatched } from '@/lib/db';
import { observeDom, setHtmlFlag } from '@/lib/dom';
import type { ModuleDef } from '../types';

const WATCHED_RATIO = 0.9;

/**
 * 已看标记：
 * 1) 播放页把进度写入 IndexedDB（本地，不上传）；
 * 2) 列表页批量查库，给看过的卡片打角标，可选直接隐藏。
 */
const def: ModuleDef = {
  id: 'feed.watchedMarker',
  label: '已看标记',
  scope: 'feed',
  enabled: (settings) => settings.feed.watched.enabled,
  create() {
    let offBridge: (() => void) | null = null;
    let offDom: (() => void) | null = null;
    let destroyed = false;
    let lastSavedAt = 0;
    let marked = 0;

    async function scanCards(hideWatched: boolean): Promise<void> {
      if (destroyed) return;
      const items = Array.from(
        document.querySelectorAll<HTMLElement>(
          'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer',
        ),
      ).filter((item) => !item.hasAttribute('data-yc-watched-checked'));
      if (items.length === 0) return;

      const pairs: Array<[HTMLElement, string]> = [];
      for (const item of items) {
        item.setAttribute('data-yc-watched-checked', '1');
        const id = getCardVideoId(item);
        if (id) pairs.push([item, id]);
      }
      if (pairs.length === 0) return;

      const watched = await getWatchedMany(Array.from(new Set(pairs.map(([, id]) => id))));
      if (destroyed) return;
      for (const [item, id] of pairs) {
        const entry = watched.get(id);
        if (entry && entry.ratio >= WATCHED_RATIO) {
          item.setAttribute('data-yc-watched', '1');
          marked += 1;
          if (hideWatched) item.setAttribute('data-yc-hidden', '1');
        }
      }
    }

    return {
      async init(ctx) {
        setHtmlFlag('data-yc-watched', 'on');
        const { hideWatched } = ctx.settings.feed.watched;
        const ready = await waitReady(3000);

        if (ready) {
          offBridge = onBridgeEvent((event) => {
            if (destroyed) return;
            if (event.type !== 'progress') return;
            const payload = event.payload ?? {};
            const videoId = String(payload.videoId ?? '');
            const duration = Number(payload.duration ?? 0);
            const time = Number(payload.time ?? 0);
            if (!videoId || !duration || duration < 30) return;
            const now = Date.now();
            if (now - lastSavedAt < 8000) return;
            lastSavedAt = now;
            void saveWatched({
              videoId,
              position: time,
              duration,
              ratio: Math.min(1, time / duration),
              updatedAt: now,
            });
          });
        }

        await scanCards(hideWatched);
        offDom = observeDom(
          () => {
            void scanCards(hideWatched);
          },
          {
            filter: (mutations) =>
              mutations.some((m) => Array.from(m.addedNodes).some((node) => node.nodeType === 1)),
          },
        );
        ctx.setNote(marked > 0 ? `已标记 ${marked} 条` : '等待列表渲染');
      },
      destroy() {
        destroyed = true;
        offBridge?.();
        offDom?.();
        setHtmlFlag('data-yc-watched', null);
      },
    };
  },
};

export default def;
