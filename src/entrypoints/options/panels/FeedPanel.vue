<script setup lang="ts">
import { computed } from 'vue';
import ListEditor from '@/components/ListEditor.vue';
import NumberField from '@/components/NumberField.vue';
import Toggle from '@/components/Toggle.vue';
import { useSettingsStore } from '@/stores/settings';

const store = useSettingsStore();
const f = computed(() => store.data.feed);
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2 class="card-title">Shorts 屏蔽</h2>
      <p class="card-desc">同时清理首页货架、搜索结果、侧栏入口三处，并隐藏被清空后留下的空白区块。</p>
      <Toggle v-model="f.blockShorts" label="隐藏所有 Shorts 入口" />
    </section>

    <section class="card">
      <h2 class="card-title">已看标记</h2>
      <Toggle
        v-model="f.watched.enabled"
        label="标记看过的视频"
        description="观看进度超过 90% 的视频会在列表里显示「已看」角标，记录仅保存在本地。"
      />
      <Toggle
        v-model="f.watched.hideWatched"
        label="直接隐藏已看视频"
        description="角标之外再进一步，把看过的卡片从推荐流里移除。"
        :disabled="!f.watched.enabled"
      />
    </section>

    <section class="card">
      <h2 class="card-title">热度过滤</h2>
      <p class="card-desc">
        YouTube 的列表页不返回点赞数，因此这里用「播放量 / 发布时间」作为质量代理指标。低于阈值的卡片会被隐藏。
      </p>
      <Toggle v-model="f.heatFilter.enabled" label="启用热度过滤" />
      <NumberField
        v-model="f.heatFilter.minViewsPerDay"
        label="最低日均播放量"
        description="只对发布超过 1 天的视频生效，避免误伤新视频。"
        :min="0"
        :max="10000000"
        :step="500"
        unit="播放/天"
        :disabled="!f.heatFilter.enabled"
      />
    </section>

    <section class="card">
      <h2 class="card-title">规则屏蔽</h2>
      <p class="card-desc">按频道名或标题关键词过滤推荐卡片。规则只在本地生效，可随配置导入导出。</p>
      <ListEditor
        v-model="f.blockRules.channels"
        label="屏蔽频道"
        description="匹配频道显示名，忽略大小写与开头的 @。"
        placeholder="例如：XX 标题党频道"
      />
      <ListEditor
        v-model="f.blockRules.keywords"
        label="标题关键词"
        description="命中任一关键词即隐藏该卡片。"
        placeholder="例如：震惊、揭秘、合集"
      />
      <Toggle
        v-model="f.blockRules.useRegex"
        label="使用正则匹配"
        description="开启后上面两栏按正则表达式解释，非法正则会被自动忽略。"
      />
    </section>

    <section class="card">
      <h2 class="card-title">推荐流位置还原</h2>
      <Toggle
        v-model="f.feedNav.enabled"
        label="返回时恢复滚动位置"
        description="YouTube 的 SPA 返回不会恢复首页滚动位置，这里按路径记录并在返回时还原。配合浏览器原生 Alt + ← 使用。"
      />
    </section>
  </div>
</template>
