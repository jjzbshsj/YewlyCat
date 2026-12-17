/**
 * 卡片信息抽取：首页 / 搜索 / 频道的卡片结构并不一致，
 * 这里做统一的"尽力而为"读取，读取失败时返回 null 而不是抛错。
 */
import { extractVideoId } from './metadata';

export function getCardHref(item: Element): string | null {
  const anchor =
    item.querySelector<HTMLAnchorElement>('a#thumbnail') ??
    item.querySelector<HTMLAnchorElement>('a#video-title-link') ??
    item.querySelector<HTMLAnchorElement>('a#video-title') ??
    item.querySelector<HTMLAnchorElement>('a[href*="/watch?v="]') ??
    item.querySelector<HTMLAnchorElement>('a[href*="/shorts/"]');
  return anchor?.getAttribute('href') ?? null;
}

export function getCardVideoId(item: Element): string | null {
  return extractVideoId(getCardHref(item));
}

export function getCardTitle(item: Element): string {
  const title =
    item.querySelector('#video-title') ??
    item.querySelector('#video-title-link') ??
    item.querySelector('h3') ??
    item.querySelector('a[aria-label]');
  if (!title) return '';
  const text = (title.textContent ?? '').trim();
  if (text) return text;
  return (title.getAttribute('aria-label') ?? '').trim();
}

export function getCardChannel(item: Element): string {
  const channel =
    item.querySelector('ytd-channel-name a') ??
    item.querySelector('#channel-name a') ??
    item.querySelector('ytd-channel-name #text') ??
    item.querySelector('.yt-content-metadata-view-model-wiz__metadata-text a');
  return (channel?.textContent ?? '').trim();
}

/** 元信息行（播放量 / 发布时间 / 直播状态） */
export function getCardMetadataTexts(item: Element): string[] {
  const nodes = item.querySelectorAll(
    '#metadata-line span, .inline-metadata-item, yt-content-metadata-view-model span, .yt-content-metadata-view-model-wiz__metadata-text',
  );
  const texts: string[] = [];
  for (const node of Array.from(nodes)) {
    const text = (node.textContent ?? '').trim();
    if (text && !texts.includes(text)) texts.push(text);
    if (texts.length >= 12) break;
  }
  return texts;
}
