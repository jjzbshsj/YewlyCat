<script setup lang="ts">
import { computed, ref } from 'vue';
import HotkeyInput from '@/components/HotkeyInput.vue';
import Toggle from '@/components/Toggle.vue';
import type { HotkeyAction } from '@/lib/settings';
import { useSettingsStore } from '@/stores/settings';

const store = useSettingsStore();
const notice = ref('');
let noticeTimer: ReturnType<typeof setTimeout> | null = null;

const ACTIONS: Array<{ key: HotkeyAction; label: string; description: string }> = [
  { key: 'speedUp', label: '加快倍速', description: '按精确倍速的步进值上调。' },
  { key: 'speedDown', label: '降低倍速', description: '按精确倍速的步进值下调。' },
  { key: 'speedReset', label: '重置倍速', description: '立即恢复到 1.00x。' },
  { key: 'screenshot', label: '截图当前帧', description: '把当前画面保存为 PNG（DRM 视频会失败）。' },
  { key: 'prevFrame', label: '上一帧', description: '暂停并回退 1/30 秒。' },
  { key: 'nextFrame', label: '下一帧', description: '暂停并前进 1/30 秒。' },
  { key: 'toggleAmbient', label: '开关环境光', description: '临时切换环境光，不修改设置项。' },
  { key: 'openSettings', label: '打开设置中心', description: '在任何页面呼出本设置页。' },
];

const bindings = computed(() => store.data.hotkeys.bindings);

function onConflict(message: string): void {
  notice.value = message;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice.value = '';
  }, 5000);
}
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2 class="card-title">页面内快捷键</h2>
      <p class="card-desc">
        点击右侧按键框后直接按下组合键即可修改。为避免与浏览器或 YouTube 原生快捷键打架，冲突组合会被拒绝。
      </p>
      <Toggle v-model="store.data.hotkeys.enabled" label="启用快捷键" />
      <p v-if="notice" class="note warn">{{ notice }}</p>
      <HotkeyInput
        v-for="action in ACTIONS"
        :key="action.key"
        :model-value="bindings[action.key]"
        :label="action.label"
        :description="action.description"
        @update:model-value="(value: string) => (bindings[action.key] = value)"
        @conflict="onConflict"
      />
    </section>

    <section class="card">
      <h2 class="card-title">全局快捷键</h2>
      <p class="card-desc">
        <span class="kbd">Alt</span> + <span class="kbd">Shift</span> + <span class="kbd">Y</span>
        由浏览器注册为扩展命令，可在
        <code class="kbd">chrome://extensions/shortcuts</code> 中修改。页面内快捷键不受页面焦点限制，仅在 YouTube 生效。
      </p>
    </section>
  </div>
</template>
