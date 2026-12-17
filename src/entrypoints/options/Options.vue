<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { onSettingsChanged } from '@/lib/storage';
import { useSettingsStore } from '@/stores/settings';
import PlayerPanel from './panels/PlayerPanel.vue';
import FeedPanel from './panels/FeedPanel.vue';
import CommentsPanel from './panels/CommentsPanel.vue';
import ThemePanel from './panels/ThemePanel.vue';
import HotkeysPanel from './panels/HotkeysPanel.vue';
import AdvancedPanel from './panels/AdvancedPanel.vue';

type TabKey = 'player' | 'feed' | 'comments' | 'theme' | 'hotkeys' | 'advanced';

const TABS: Array<{ key: TabKey; label: string; hint: string }> = [
  { key: 'player', label: '播放器', hint: '倍速 · 环境光' },
  { key: 'feed', label: '推荐流', hint: 'Shorts · 过滤' },
  { key: 'comments', label: '评论', hint: '折叠 · 过滤' },
  { key: 'theme', label: '界面', hint: '配色 · 密度' },
  { key: 'hotkeys', label: '快捷键', hint: '自定义' },
  { key: 'advanced', label: '高级', hint: '备份 · 诊断' },
];

const PANELS = {
  player: PlayerPanel,
  feed: FeedPanel,
  comments: CommentsPanel,
  theme: ThemePanel,
  hotkeys: HotkeysPanel,
  advanced: AdvancedPanel,
};

const store = useSettingsStore();
const active = ref<TabKey>('player');
const notice = ref('');
const version = browser.runtime.getManifest().version;

const currentPanel = computed(() => PANELS[active.value]);
const activeMeta = computed(() => TABS.find((tab) => tab.key === active.value) ?? TABS[0]);
const dirty = computed(() => store.isDirty);

const statusText = computed(() => {
  if (!store.loaded) return '正在读取配置…';
  if (store.isDirty) return '有未保存的更改';
  return store.savedAt ? `已保存 ${new Date(store.savedAt).toLocaleTimeString('zh-CN', { hour12: false })}` : '所有更改已保存';
});

let offExternal: (() => void) | null = null;
let noticeTimer: ReturnType<typeof setTimeout> | null = null;

function flash(text: string): void {
  notice.value = text;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice.value = '';
  }, 2200);
}

async function save(): Promise<void> {
  if (!dirty.value || store.saving) return;
  try {
    await store.persist();
    flash('设置已保存并立即生效');
  } catch (error) {
    flash(`保存失败：${(error as Error).message}`);
  }
}

async function discard(): Promise<void> {
  await store.discard();
  flash('已放弃未保存的更改');
}

function onKeydown(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
  event.preventDefault();
  void save();
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!dirty.value) return;
  event.preventDefault();
  event.returnValue = '';
}

onMounted(async () => {
  await store.load();
  offExternal = onSettingsChanged((next) => store.syncExternal(next));
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('beforeunload', onBeforeUnload);
});

onBeforeUnmount(() => {
  offExternal?.();
  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('beforeunload', onBeforeUnload);
  if (noticeTimer) clearTimeout(noticeTimer);
});
</script>

<template>
  <div class="shell">
    <aside class="side">
      <div class="brand">
        <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M6 9.5 10 4l4.2 4.2h3.6L22 4l4 5.5c1.6 2.2 2 4 2 7.2C28 24 23.2 28 16 28S4 24 4 16.7c0-3.2.4-5 2-7.2Z"
            fill="var(--yc-accent)"
          />
          <path d="M13 12.6 22 17l-9 4.4v-8.8Z" fill="#141414" />
        </svg>
        <div>
          <div class="brand-name">YewlyCat</div>
          <div class="brand-sub">YouTube 增强层</div>
        </div>
      </div>

      <nav class="nav" aria-label="设置分类">
        <button
          v-for="tab in TABS"
          :key="tab.key"
          type="button"
          class="nav-btn"
          :class="{ active: active === tab.key }"
          :aria-current="active === tab.key ? 'page' : undefined"
          @click="active = tab.key"
        >
          <span>{{ tab.label }}</span>
          <span class="nav-count">{{ tab.hint }}</span>
        </button>
      </nav>

      <div class="side-foot">
        <div>v{{ version }} · Manifest V3</div>
        <div>零网络请求 · 数据仅存本地</div>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <h1>{{ activeMeta.label }}设置</h1>
        <span class="topbar-hint">改完记得点底部「保存设置」</span>
      </header>

      <component :is="currentPanel" />

      <footer class="savebar" aria-live="polite">
        <div class="savebar-info">
          <span class="savebar-dot" :class="{ dirty }" />
          <span>{{ statusText }}</span>
          <span v-if="notice" class="savebar-notice">{{ notice }}</span>
        </div>
        <div class="savebar-actions">
          <span class="savebar-tip"><span class="kbd">Ctrl</span> + <span class="kbd">S</span></span>
          <button v-if="dirty" type="button" class="btn btn-ghost" @click="discard">放弃更改</button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="!dirty || store.saving"
            @click="save"
          >
            {{ store.saving ? '保存中…' : '保存设置' }}
          </button>
        </div>
      </footer>
    </main>
  </div>
</template>
