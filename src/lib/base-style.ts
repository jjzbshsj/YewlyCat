/** 全局基础样式，随 content script 一次性注入 */
export const BASE_CSS = `
[data-yc-hidden="1"] { display: none !important; }

/* 评论区时间戳链接 */
.yc-ts {
  color: var(--yt-spec-call-to-action, #3ea6ff);
  cursor: pointer;
  text-decoration: none;
  border-bottom: 1px dotted currentColor;
}
.yc-ts:hover { text-decoration: underline; }
.yc-ts:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

/* 已看角标 */
html[data-yc-watched="on"] ytd-rich-item-renderer[data-yc-watched="1"] { position: relative; }
html[data-yc-watched="on"] ytd-rich-item-renderer[data-yc-watched="1"]::after {
  content: "已看";
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.8);
  color: #fff;
  font-size: 11px;
  line-height: 1.6;
  letter-spacing: 0.4px;
  pointer-events: none;
}
html[data-yc-watched="on"] ytd-video-renderer[data-yc-watched="1"],
html[data-yc-watched="on"] ytd-grid-video-renderer[data-yc-watched="1"] { opacity: 0.82; }
html[data-yc-watched="on"] ytd-video-renderer[data-yc-watched="1"] #video-title,
html[data-yc-watched="on"] ytd-grid-video-renderer[data-yc-watched="1"] #video-title {
  color: var(--yt-spec-text-secondary);
}

/* 评论折叠按钮 */
.yc-fold {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 6px 0 2px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(255,255,255,.16));
  background: transparent;
  color: var(--yt-spec-text-secondary, #aaa);
  font-size: 12px;
  cursor: pointer;
}
.yc-fold:hover { background: var(--yt-spec-10-percent-layer, rgba(255,255,255,.1)); }
`;
