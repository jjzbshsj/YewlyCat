<script setup lang="ts">
import { ref } from 'vue';
import DiagnosticsPanel from '@/components/DiagnosticsPanel.vue';
import Toggle from '@/components/Toggle.vue';
import { clearWatchedRecords } from '@/lib/messaging';
import { useSettingsStore } from '@/stores/settings';

const store = useSettingsStore();
const fileInput = ref<HTMLInputElement | null>(null);
const message = ref('');
const busy = ref(false);

function setMessage(text: string): void {
  message.value = text;
  setTimeout(() => {
    if (message.value === text) message.value = '';
  }, 5000);
}

async function onExport(): Promise<void> {
  busy.value = true;
  try {
    const text = await store.exportText();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `yewlycat-settings-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage('配置已导出为 JSON 文件');
  } catch (error) {
    setMessage(`导出失败：${(error as Error).message}`);
  } finally {
    busy.value = false;
  }
}

function pickFile(): void {
  fileInput.value?.click();
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    await store.importText(text);
    setMessage('配置已导入并生效');
  } catch (error) {
    setMessage(`导入失败：${(error as Error).message}`);
  } finally {
    input.value = '';
  }
}

async function onReset(): Promise<void> {
  if (!confirm('确定恢复全部默认设置？已保存的屏蔽规则与快捷键会被重置。')) return;
  await store.reset();
  setMessage('已恢复默认设置');
}

async function onClearWatched(): Promise<void> {
  const ok = await clearWatchedRecords();
  setMessage(ok ? '已清除当前 YouTube 页面源的已看记录' : '清除失败：请先把当前标签页切到 YouTube 并刷新');
}
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2 class="card-title">配置备份</h2>
      <p class="card-desc">导出为 JSON 后可跨设备迁移；导入时会自动补齐缺失字段并纠正非法值。</p>
      <div class="btn-row">
        <button type="button" class="btn" :disabled="busy" @click="onExport">导出配置</button>
        <button type="button" class="btn" @click="pickFile">导入配置</button>
        <button type="button" class="btn btn-danger" @click="onReset">恢复默认</button>
        <input ref="fileInput" type="file" accept="application/json" hidden @change="onFile" />
      </div>
      <p v-if="message" class="note">{{ message }}</p>
    </section>

    <section class="card">
      <h2 class="card-title">本地数据</h2>
      <p class="card-desc">
        已看标记保存在 YouTube 页面源的 IndexedDB 中，不出现在扩展存储里，也不会上传。
      </p>
      <div class="btn-row">
        <button type="button" class="btn" @click="onClearWatched">清除已看记录</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">调试</h2>
      <Toggle
        v-model="store.data.advanced.debug"
        label="输出调试日志"
        description="在页面控制台打印模块初始化、桥通信与选择器失配信息。"
      />
      <p class="note">
        隐私说明：本扩展不发起任何网络请求，不采集观看行为；所有配置与记录仅保存在本地浏览器。
      </p>
    </section>

    <DiagnosticsPanel />
  </div>
</template>
