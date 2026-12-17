/**
 * 从 YouTube 卡片/评论的本地化文本里抽取结构化信息。
 * 多语言（en / zh-CN / zh-TW / ja / de / ru / ko）都要能解析，
 * 因为页面上出现的是用户语言，而非固定英文。
 */

const MULTIPLIER: Array<[RegExp, number]> = [
  [/^(k|thousand|tys|тыс|千|천)$/i, 1e3],
  [/^(m|mio|mil|mln|миллион|млн|百万|萬|백만)$/i, 1e6],
  [/^(b|bn|mrd|млрд|十亿|億|억)$/i, 1e9],
  [/^(万|萬|まん|만)$/i, 1e4],
  [/^(亿|億|おく|억)$/i, 1e8],
];

const VIEW_WORDS = /(views?|view|观看|次观看|回視聴|再生|조회수|aufrufe|просмотр|visualiza|vues|visninger)/i;

/** "1.2M views" / "1,2 Mio. Aufrufe" / "3.4万次观看" -> 1200000 / 1200000 / 34000 */
export function parseViewCount(text: string): number | null {
  if (!text) return null;
  const cleaned = text.replace(/\u00a0/g, ' ').trim();
  const match = cleaned.match(/([\d][\d.,\s]*)\s*([A-Za-z\u4e00-\u9fa5\u0400-\u04ff]{0,8})?/);
  if (!match) return null;

  let numberPart = match[1].trim();
  let suffix = (match[2] ?? '').trim();
  // 后缀可能紧贴量词（"3.4万次观看"）或包含额外单词（"Mio. Aufrufe"）
  const candidates = [suffix.split(/[\s.]+/)[0] ?? '', suffix.slice(0, 2), suffix.slice(0, 1)];

  let multiplier = 1;
  outer: for (const [re, value] of MULTIPLIER) {
    for (const candidate of candidates) {
      if (re.test(candidate)) {
        multiplier = value;
        break outer;
      }
    }
  }

  if (multiplier > 1) {
    numberPart = numberPart.replace(/\s/g, '').replace(',', '.');
  } else {
    numberPart = numberPart.replace(/[\s.,]/g, '');
  }

  const value = Number.parseFloat(numberPart);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * multiplier);
}

const AGE_UNITS: Array<[RegExp, number]> = [
  [/(second|sec|秒|초)/i, 1 / 3600],
  [/(minute|min|分钟|分|분)/i, 1 / 60],
  [/(hour|hr|小时|時間|時間前|시간)/i, 1],
  [/(day|天|日|일)/i, 24],
  [/(week|周|週|주)/i, 24 * 7],
  [/(month|个月|個月|月|か月|개월)/i, 24 * 30],
  [/(year|年|年間|년)/i, 24 * 365],
];

/** "3 days ago" / "3天前" / "3 日前" -> 72（小时）。无法解析返回 null */
export function parseAgeHours(text: string): number | null {
  if (!text) return null;
  if (/(刚刚|just now|たった今|방금)/i.test(text)) return 0;
  const match = text.match(/(\d+)\s*([A-Za-z\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]{1,6})/);
  if (!match) return null;
  const amount = Number.parseInt(match[1], 10);
  if (!Number.isFinite(amount)) return null;
  const unitText = match[2];
  for (const [re, hours] of AGE_UNITS) {
    if (re.test(unitText)) return amount * hours;
  }
  return null;
}

export function viewsPerDay(views: number, ageHours: number | null): number | null {
  if (ageHours === null) return null;
  const days = Math.max(ageHours / 24, 0.05);
  return views / days;
}

/** 从卡片元信息（通常是 #metadata-line 的若干 span）里抽出播放量与发布时间 */
export function parseCardMetadata(texts: string[]): { views: number | null; ageHours: number | null } {
  let views: number | null = null;
  let ageHours: number | null = null;
  for (const text of texts) {
    if (views === null && VIEW_WORDS.test(text)) {
      views = parseViewCount(text);
      continue;
    }
    if (ageHours === null) {
      const parsed = parseAgeHours(text);
      if (parsed !== null) ageHours = parsed;
    }
  }
  return { views, ageHours };
}

const VIDEO_ID_RE = /(?:v=|\/shorts\/|\/embed\/|youtu\.be\/)([\w-]{11})/;

export function extractVideoId(href: string | null | undefined): string | null {
  if (!href) return null;
  const match = href.match(VIDEO_ID_RE);
  return match ? match[1] : null;
}

export function isShortsHref(href: string | null | undefined): boolean {
  return !!href && /\/shorts\//.test(href);
}

/** 频道名归一化，用于频道屏蔽规则比对 */
export function normalizeChannelName(name: string): string {
  return name.trim().toLowerCase().replace(/^@/, '');
}
