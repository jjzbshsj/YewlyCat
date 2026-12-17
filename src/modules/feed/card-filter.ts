import { getCardChannel, getCardMetadataTexts, getCardTitle } from '@/lib/card';
import { observeDom } from '@/lib/dom';
import { normalizeChannelName, parseCardMetadata, viewsPerDay } from '@/lib/metadata';
import type { ModuleContext, ModuleDef } from '../types';

const CARD_SELECTOR = 'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer';

function buildMatcher(rules: string[], useRegex: boolean): (text: string) => boolean {
  const cleaned = rules.map((rule) => rule.trim()).filter(Boolean);
  if (cleaned.length === 0) return () => false;
  if (useRegex) {
    const regexes: RegExp[] = [];
    for (const rule of cleaned) {
      try {
        regexes.push(new RegExp(rule, 'i'));
      } catch {
        // 非法正则直接跳过，避免整条规则集失效
      }
    }
    return (text) => regexes.some((re) => re.test(text));
  }
  const lowered = cleaned.map((rule) => rule.toLowerCase());
  return (text) => {
    const value = text.toLowerCase();
    return lowered.some((rule) => value.includes(rule));
  };
}

/**
 * 推荐流过滤（F2-2 + F2-6）：
 * - 热度阈值：用「播放量 / 天」作为质量代理指标（列表页不提供点赞数，无法算真实赞播比）
 * - 规则屏蔽：频道名 / 标题关键词，支持正则
 * 只加属性 + CSS 隐藏，不改动卡片本身。
 */
const def: ModuleDef = {
  id: 'feed.cardFilter',
  label: '推荐流过滤',
  scope: 'feed',
  enabled: (settings) =>
    settings.feed.heatFilter.enabled ||
    settings.feed.blockRules.channels.length > 0 ||
    settings.feed.blockRules.keywords.length > 0,
  create() {
    let offDom: (() => void) | null = null;
    let destroyed = false;
    let filtered = 0;
    const touched = new Set<HTMLElement>();

    function unhide(): void {
      for (const el of touched) {
        el.removeAttribute('data-yc-filtered');
        el.removeAttribute('data-yc-hidden');
      }
      touched.clear();
      for (const el of Array.from(document.querySelectorAll('[data-yc-filter-scanned]'))) {
        el.removeAttribute('data-yc-filter-scanned');
      }
    }

    function scan(ctx: ModuleContext): void {
      if (destroyed) return;
      const { heatFilter, blockRules } = ctx.settings.feed;
      const channelMatcher = buildMatcher(blockRules.channels, blockRules.useRegex);
      const keywordMatcher = buildMatcher(blockRules.keywords, blockRules.useRegex);

      const cards = Array.from(document.querySelectorAll<HTMLElement>(CARD_SELECTOR)).filter(
        (card) => !card.hasAttribute('data-yc-filter-scanned'),
      );

      for (const card of cards) {
        card.setAttribute('data-yc-filter-scanned', '1');
        const title = getCardTitle(card);
        const channel = getCardChannel(card);

        if ((channel && channelMatcher(normalizeChannelName(channel))) || (title && keywordMatcher(title))) {
          card.setAttribute('data-yc-filtered', '1');
          card.setAttribute('data-yc-hidden', '1');
          touched.add(card);
          filtered += 1;
          continue;
        }

        if (heatFilter.enabled) {
          const meta = parseCardMetadata(getCardMetadataTexts(card));
          if (meta.views !== null && meta.ageHours !== null && meta.ageHours > 24) {
            const perDay = viewsPerDay(meta.views, meta.ageHours);
            if (perDay !== null && perDay < heatFilter.minViewsPerDay) {
              card.setAttribute('data-yc-filtered', '1');
              card.setAttribute('data-yc-hidden', '1');
              touched.add(card);
              filtered += 1;
            }
          }
        }
      }

      ctx.setNote(filtered > 0 ? `已过滤 ${filtered} 条` : '运行中');
    }

    return {
      init(ctx) {
        scan(ctx);
        offDom = observeDom(() => scan(ctx), {
          filter: (mutations) => mutations.some((m) => m.addedNodes.length > 0),
        });
      },
      destroy() {
        destroyed = true;
        offDom?.();
        unhide();
      },
    };
  },
};

export default def;
