import { describe, expect, it } from 'vitest';
import {
  extractVideoId,
  isShortsHref,
  normalizeChannelName,
  parseAgeHours,
  parseCardMetadata,
  parseViewCount,
  viewsPerDay,
} from '@/lib/metadata';

describe('parseViewCount', () => {
  it('解析英文缩写', () => {
    expect(parseViewCount('1.2M views')).toBe(1_200_000);
    expect(parseViewCount('12K views')).toBe(12_000);
    expect(parseViewCount('1,234 views')).toBe(1_234);
  });

  it('解析中文量词', () => {
    expect(parseViewCount('3.4万次观看')).toBe(34_000);
    expect(parseViewCount('1.2亿次观看')).toBe(120_000_000);
    expect(parseViewCount('5678次观看')).toBe(5_678);
  });

  it('解析德语逗号小数', () => {
    expect(parseViewCount('1,2 Mio. Aufrufe')).toBe(1_200_000);
  });

  it('无法解析时返回 null', () => {
    expect(parseViewCount('No views')).toBeNull();
    expect(parseViewCount('')).toBeNull();
  });
});

describe('parseAgeHours', () => {
  it('英文相对时间', () => {
    expect(parseAgeHours('3 days ago')).toBe(72);
    expect(parseAgeHours('2 weeks ago')).toBe(336);
    expect(parseAgeHours('45 minutes ago')).toBeCloseTo(0.75, 5);
  });

  it('中日韩相对时间', () => {
    expect(parseAgeHours('2小时前')).toBe(2);
    expect(parseAgeHours('1 个月前')).toBe(720);
    expect(parseAgeHours('3 週間前')).toBe(504);
  });

  it('刚刚与直播', () => {
    expect(parseAgeHours('刚刚')).toBe(0);
    expect(parseAgeHours('Live')).toBeNull();
  });
});

describe('viewsPerDay', () => {
  it('按天计算', () => {
    expect(viewsPerDay(1200, 24)).toBe(1200);
    expect(viewsPerDay(600, 48)).toBe(300);
  });

  it('缺少发布时间返回 null', () => {
    expect(viewsPerDay(1000, null)).toBeNull();
  });

  it('极短时长不会放大到无穷', () => {
    const value = viewsPerDay(100, 0);
    expect(value).toBe(2000);
  });
});

describe('parseCardMetadata', () => {
  it('从元信息行同时抽出播放量与时间', () => {
    const meta = parseCardMetadata(['1.2M views', '3 days ago']);
    expect(meta.views).toBe(1_200_000);
    expect(meta.ageHours).toBe(72);
  });

  it('顺序颠倒也能识别', () => {
    const meta = parseCardMetadata(['2 days ago', '8.5K views']);
    expect(meta.views).toBe(8_500);
    expect(meta.ageHours).toBe(48);
  });
});

describe('链接与频道名处理', () => {
  it('从多种链接抽取 videoId', () => {
    expect(extractVideoId('/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractVideoId('https://www.youtube.com/shorts/abc12345678')).toBe('abc12345678');
    expect(extractVideoId('/feed/trending')).toBeNull();
  });

  it('识别 Shorts 链接', () => {
    expect(isShortsHref('/shorts/abc12345678')).toBe(true);
    expect(isShortsHref('/watch?v=abc12345678')).toBe(false);
  });

  it('频道名归一化', () => {
    expect(normalizeChannelName('  @SomeChannel ')).toBe('somechannel');
  });
});
