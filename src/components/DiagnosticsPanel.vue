<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { DiagnosticReport } from '@/lib/diagnostics';
import { requestDiagnostics } from '@/lib/messaging';

const report = ref<DiagnosticReport | null>(null);
const loading = ref(false);
const error = ref('');

const PAGE_LABEL: Record<string, string> = {
  home: '首页',
  watch: '视频页',
  search: '搜索页',
  channel: '频道页',
  playlist: '播放列表',
  other: '其他',
};

const STATE_LABEL: Record<string, string> = {
  running: '运行中',
  skipped: '跳过',
  error: '错误',
};

const STATE_CLASS: Record<string, string> = {
  running: 'tag-ok',
  skipped: 'tag-skip',
  error: 'tag-err',
};

async function refresh(): Promise<void> {
  loading.value = true;
  error.value = '';
  const result = await requestDiagnostics();
  report.value = result;
  if (!result) {
    error.value = '未能连接当前标签页。请确认当前窗口停在 YouTube 页面，并在安装/更新扩展后刷新该页面。';
  }
  loading.value = false;
}

onMounted(refresh);
</script>

<template>
  <div class="card" style="padding-bottom: 14px">
    <div class="card-title">
      <span>运行状态诊断</span>
      <button type="button" class="btn btn-ghost" :disabled="loading" @click="refresh">
        {{ loading ? '读取中…' : '刷新' }}
      </button>
    </div>
    <p class="card-desc">
      读取当前标签页内容脚本上报的模块状态、选择器命中情况与播放器桥延迟。用于排查 YouTube 改版导致的功能失效。
    </p>

    <p v-if="error" class="note warn">{{ error }}</p>

    <template v-if="report">
      <div class="summary">
        <span class="chip">页面：{{ PAGE_LABEL[report.page] ?? report.page }}</span>
        <span class="chip">
          播放器桥：
          <span :class="report.bridge.ready ? 'tag-ok' : 'tag-err'">
            {{ report.bridge.ready ? '已连接' : '未连接' }}
          </span>
        </span>
        <span class="chip">往返延迟：{{ report.bridge.latencyMs >= 0 ? `${report.bridge.latencyMs} ms` : '—' }}</span>
        <span v-if="report.player" class="chip">倍速：{{ report.player.rate?.toFixed(2) }}x</span>
        <span v-if="report.player" class="chip">
          {{ report.player.drm ? 'DRM 内容' : '普通内容' }}
        </span>
      </div>

      <table class="table">
        <thead>
          <tr>
            <th style="width: 30%">模块</th>
            <th style="width: 14%">状态</th>
            <th style="width: 12%">耗时</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="module in report.modules" :key="module.id">
            <td>
              <div>{{ module.label }}</div>
              <div class="hint">{{ module.id }}</div>
            </td>
            <td :class="STATE_CLASS[module.state]">{{ STATE_LABEL[module.state] }}</td>
            <td>{{ module.ms ? `${module.ms} ms` : '—' }}</td>
            <td>
              <span v-if="module.error" class="tag-err">{{ module.error }}</span>
              <span v-else>{{ module.note ?? '—' }}</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="report.selectors.length" class="selectors">
        <div class="selectors-title">选择器命中</div>
        <div class="selectors-list">
          <span
            v-for="item in report.selectors.slice(0, 10)"
            :key="item.key"
            class="chip"
            :class="{ bad: item.hit === 0 && item.miss > 0 }"
          >
            {{ item.key }} · {{ item.hit }}/{{ item.hit + item.miss }}
          </span>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.card-title {
  justify-content: space-between;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0 14px;
}

.chip {
  font-size: 11.5px;
  color: var(--yc-muted);
  border: 1px solid var(--yc-border);
  border-radius: 999px;
  padding: 2px 10px;
  background: #13161c;
}

.chip.bad {
  color: #ffc86b;
  border-color: rgba(255, 200, 107, 0.3);
}

.selectors {
  margin-top: 14px;
}

.selectors-title {
  font-size: 12px;
  color: var(--yc-muted);
  margin-bottom: 8px;
}

.selectors-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
</style>
