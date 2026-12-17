<script setup lang="ts">
import { computed } from 'vue';
import Toggle from '@/components/Toggle.vue';
import { useSettingsStore } from '@/stores/settings';

const store = useSettingsStore();
const t = computed(() => store.data.theme);

const DENSITY_OPTIONS = [
  { value: 0, label: '跟随 YouTube 默认' },
  { value: 3, label: '3 列（大缩略图）' },
  { value: 4, label: '4 列' },
  { value: 5, label: '5 列（紧凑）' },
  { value: 6, label: '6 列（极紧凑）' },
];

function onAccent(event: Event): void {
  store.data.theme.accent = (event.target as HTMLInputElement).value;
}
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2 class="card-title">主题模式</h2>
      <p class="card-desc">
        可以强制 YouTube 使用浅色或深色，覆盖它自己的主题设置；选「跟随 YouTube」则完全交回网站控制。
      </p>
      <div class="row">
        <div class="row-text">
          <div class="row-label">浅色 / 深色</div>
          <div class="row-desc">环境光、遮罩与顶栏磨砂会自动按主题适配。</div>
        </div>
        <div class="row-control">
          <select v-model="store.data.theme.mode" class="input" aria-label="主题模式">
            <option value="auto">跟随 YouTube</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">强调色</h2>
      <p class="card-desc">
        覆盖 YouTube 的 <code class="kbd">--yt-spec-static-brand-red</code> 等 CSS 变量，影响进度条、订阅按钮与链接色。
      </p>
      <div class="row">
        <div class="row-text">
          <div class="row-label">主题强调色</div>
          <div class="row-desc">
            {{ t.accent ? `当前：${t.accent}` : '当前跟随 YouTube 默认红色' }}
          </div>
        </div>
        <div class="row-control">
          <input
            class="color-input"
            type="color"
            :value="t.accent || '#ff7a45'"
            aria-label="主题强调色"
            @input="onAccent"
          />
          <button type="button" class="btn btn-ghost" @click="t.accent = ''">跟随默认</button>
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">布局密度</h2>
      <div class="row">
        <div class="row-text">
          <div class="row-label">首页网格列数</div>
          <div class="row-desc">覆盖 YouTube 的 --ytd-rich-grid-items-per-row 变量，切换不需要刷新。</div>
        </div>
        <div class="row-control">
          <select v-model.number="t.density" class="input" aria-label="首页网格列数">
            <option v-for="option in DENSITY_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">元素显隐</h2>
      <p class="card-desc">隐藏不需要的页面模块。全部通过 CSS 完成，随时可逆。</p>
      <Toggle v-model="t.hideSidebar" label="隐藏左侧导航栏" description="同时收掉迷你侧栏，内容区自动占满宽度。" />
      <Toggle v-model="t.hideComments" label="隐藏视频页评论区" description="只想看视频、不想看评论时使用。" />
      <Toggle v-model="t.hideLive" label="隐藏直播推荐" description="从首页与搜索结果中移除直播卡片。" />
      <Toggle v-model="t.hideShortsEntry" label="隐藏侧栏 Shorts 入口" description="与推荐流模块的 Shorts 屏蔽相互独立，可只保留其中一项。" />
    </section>
  </div>
</template>
