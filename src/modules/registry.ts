import type { ModuleDef } from './types';
import theme from './theme/theme';
import shortsBlocker from './feed/shorts-blocker';
import cardFilter from './feed/card-filter';
import watchedMarker from './feed/watched-marker';
import feedNav from './feed/feed-nav';
import treeView from './comments/tree-view';
import keywordFilter from './comments/keyword-filter';
import timestampJump from './comments/timestamp-jump';
import pagination from './comments/pagination';
import speedMemory from './player/speed-memory';
import widescreen from './player/widescreen';
import autoplay from './player/autoplay';
import ambientLight from './player/ambient-light';
import volumeLeveling from './player/volume-leveling';
import hotkeys from './hotkeys/hotkeys';

/**
 * 模块注册表。顺序即初始化顺序：
 * 样式类模块先执行，避免页面先渲染成"裸"形态再被改样式。
 */
export const MODULE_DEFS: ModuleDef[] = [
  theme,
  shortsBlocker,
  cardFilter,
  watchedMarker,
  feedNav,
  treeView,
  keywordFilter,
  timestampJump,
  pagination,
  speedMemory,
  widescreen,
  autoplay,
  ambientLight,
  volumeLeveling,
  hotkeys,
];
