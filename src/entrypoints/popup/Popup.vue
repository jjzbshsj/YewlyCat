<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { DiagnosticReport } from '@/lib/diagnostics';
import { requestDiagnostics } from '@/lib/messaging';
import { DEFAULT_SETTINGS, normalizeSettings, type ModuleKey, type Settings } from '@/lib/settings';
import { getSettings, onSettingsChanged, updateSettings } from '@/lib/storage';

const settings = ref<Settings>(normalizeSettings(DEFAULT_SETTINGS));
const report = ref<DiagnosticReport | null>(null);
const checking = ref(true);
const version = browser.runtime.getManifest().version;
let offSettings: (() => void) | null = null;

const THEME_MODES: Array<{ value: 'auto' | 'light' | 'dark'; label: string }> = [
  { value: 'auto', label: '跟随' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

const MODULES: Array<{ key: ModuleKey; label: string; hint: string }> = [
  { key: 'player', label: '播放器增强', hint: '倍速记忆 · 环境光 · 音量均衡' },
  { key: 'feed', label: '推荐流清理', hint: 'Shorts 屏蔽 · 已看标记 · 规则过滤' },
  { key: 'comments', label: '评论增强', hint: '树状折叠 · 关键词过滤 · 时间戳' },
  { key: 'theme', label: '界面增强', hint: '强调色 · 网格密度 · 元素显隐' },
];

const PAGE_LABEL: Record<string, string> = {
  home: '首页',
  watch: '视频页',
  search: '搜索页',
  channel: '频道页',
  playlist: '播放列表',
  other: '其他页面',
};

const runningCount = computed(
  () => report.value?.modules.filter((module) => module.state === 'running').length ?? 0,
);

const statusText = computed(() => {
  if (checking.value) return '正在读取当前页面…';
  if (!report.value) return '当前标签页未注入（需要 YouTube 页面）';
  const page = PAGE_LABEL[report.value.page] ?? report.value.page;
  const bridge = report.value.bridge.ready ? '桥已连接' : '桥未连接';
  return `${page} · ${runningCount.value} 个模块运行 · ${bridge}`;
});

async function setThemeMode(mode: 'auto' | 'light' | 'dark'): Promise<void> {
  settings.value = await updateSettings((draft) => {
    draft.theme.mode = mode;
  });
}

async function toggle(key: ModuleKey): Promise<void> {
  settings.value = await updateSettings((draft) => {
    draft.modules[key] = !draft.modules[key];
  });
}

async function refreshReport(): Promise<void> {
  checking.value = true;
  report.value = await requestDiagnostics();
  checking.value = false;
}

function openOptions(): void {
  void browser.runtime.openOptionsPage();
}

onMounted(async () => {
  settings.value = await getSettings();
  offSettings = onSettingsChanged((next) => {
    settings.value = next;
  });
  await refreshReport();
});

onUnmounted(() => offSettings?.());
</script>

<template>
  <div class="popup">
    <header class="head">
      <div class="brand">
        <svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M6 9.5 10 4l4.2 4.2h3.6L22 4l4 5.5c1.6 2.2 2 4 2 7.2C28 24 23.2 28 16 28S4 24 4 16.7c0-3.2.4-5 2-7.2Z"
            fill="var(--yc-accent)"
          />
          <path d="M13 12.6 22 17l-9 4.4v-8.8Z" fill="#141414" />
        </svg>
        <div>
          <div class="name">YewlyCat</div>
          <div class="sub">YouTube 增强层</div>
        </div>
      </div>
      <span class="version">v{{ version }}</span>
    </header>

    <div class="status" :class="{ muted: !report }">
      <span class="dot" :class="{ on: Boolean(report?.bridge.ready) }" />
      <span>{{ statusText }}</span>
      <button class="refresh" type="button" title="刷新当前页面状态" @click="refreshReport">刷新</button>
    </div>

    <div class="theme-row">
      <span class="theme-label">主题</span>
      <div class="seg" role="group" aria-label="主题模式">
        <button
          v-for="mode in THEME_MODES"
          :key="mode.value"
          type="button"
          class="seg-btn"
          :class="{ active: settings.theme.mode === mode.value }"
          @click="setThemeMode(mode.value)"
        >
          {{ mode.label }}
        </button>
      </div>
    </div>

    <ul class="list">
      <li v-for="item in MODULES" :key="item.key" class="item">
        <div class="item-text">
          <div class="label">{{ item.label }}</div>
          <div class="hint">{{ item.hint }}</div>
        </div>
        <label class="switch">
          <input
            type="checkbox"
            :checked="settings.modules[item.key]"
            :aria-label="item.label"
            @change="toggle(item.key)"
          />
          <span class="slider" />
        </label>
      </li>
    </ul>

    <div class="tips">
      <span><kbd>Alt</kbd> <kbd>↑</kbd>/<kbd>↓</kbd> 倍速</span>
      <span><kbd>Alt</kbd> <kbd>L</kbd> 环境光</span>
      <span><kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd> 截图</span>
    </div>

    <button class="primary" type="button" @click="openOptions">打开设置中心</button>
  </div>
</template>

<style scoped>
.popup {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mark {
  width: 32px;
  height: 32px;
}

.name {
  font-size: 15px;
  font-weight: 650;
  letter-spacing: 0.2px;
}

.sub {
  color: var(--yc-muted);
  font-size: 11px;
  margin-top: 2px;
}

.version {
  color: var(--yc-muted);
  font-size: 11px;
  padding-top: 2px;
}

.status {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--yc-surface);
  border: 1px solid var(--yc-border);
  color: var(--yc-muted);
  font-size: 11.5px;
}

.status.muted {
  color: #7f868f;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #5c636b;
  flex: 0 0 auto;
}

.dot.on {
  background: #35c46b;
  box-shadow: 0 0 0 3px rgba(53, 196, 107, 0.16);
}

.status > span:nth-child(2) {
  flex: 1;
  line-height: 1.35;
}

.refresh {
  border: none;
  background: none;
  color: var(--yc-accent);
  font-size: 11px;
  padding: 0;
}

.theme-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--yc-border);
  border-radius: 8px;
  background: var(--yc-surface);
}

.theme-label {
  font-size: 12px;
  color: var(--yc-muted);
}

.seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: #0c0e12;
  border: 1px solid var(--yc-border);
}

.seg-btn {
  border: none;
  background: transparent;
  color: var(--yc-muted);
  font-size: 11.5px;
  padding: 4px 10px;
  border-radius: 999px;
}

.seg-btn.active {
  background: var(--yc-accent-soft);
  color: var(--yc-accent);
  font-weight: 600;
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--yc-border);
  border-radius: var(--yc-radius);
  overflow: hidden;
}

.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  background: var(--yc-surface);
}

.item + .item {
  border-top: 1px solid var(--yc-border);
}

.label {
  font-size: 12.5px;
  font-weight: 550;
}

.hint {
  font-size: 11px;
  color: var(--yc-muted);
  margin-top: 2px;
}

.switch {
  position: relative;
  display: inline-flex;
  width: 34px;
  height: 20px;
  flex: 0 0 auto;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}

.slider {
  position: absolute;
  inset: 0;
  background: #2c313a;
  border-radius: 999px;
  transition: background 160ms ease;
}

.slider::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  transition: transform 160ms ease;
}

.switch input:checked + .slider {
  background: var(--yc-accent);
}

.switch input:checked + .slider::after {
  transform: translateX(14px);
}

.switch input:focus-visible + .slider {
  outline: 2px solid var(--yc-accent);
  outline-offset: 2px;
}

.tips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  color: var(--yc-muted);
  font-size: 10.5px;
}

kbd {
  background: var(--yc-surface-2);
  border: 1px solid var(--yc-border);
  border-radius: 4px;
  padding: 0 4px;
  font-size: 10px;
  font-family: ui-monospace, monospace;
}

.primary {
  border: none;
  border-radius: 8px;
  padding: 9px;
  background: var(--yc-accent);
  color: #191008;
  font-weight: 650;
  font-size: 12.5px;
}

.primary:hover {
  filter: brightness(1.06);
}
</style>
