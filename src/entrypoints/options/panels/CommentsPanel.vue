<script setup lang="ts">
import { computed } from 'vue';
import ListEditor from '@/components/ListEditor.vue';
import NumberField from '@/components/NumberField.vue';
import Toggle from '@/components/Toggle.vue';
import { useSettingsStore } from '@/stores/settings';

const store = useSettingsStore();
const c = computed(() => store.data.comments);
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2 class="card-title">树状折叠</h2>
      <p class="card-desc">
        不重建评论 DOM，只给回复加缩进与折叠按钮，因此 YouTube 自己的「加载更多回复」「排序」仍然可用。
      </p>
      <Toggle v-model="c.treeView" label="回复缩进与线程折叠" />
    </section>

    <section class="card">
      <h2 class="card-title">分页浏览</h2>
      <p class="card-desc">用「加载更多」按钮替代无限滚动，避免一屏堆几百条评论。</p>
      <Toggle v-model="c.pagination.enabled" label="启用评论分页" />
      <NumberField
        v-model="c.pagination.pageSize"
        label="每页条数"
        :min="10"
        :max="200"
        :step="10"
        unit="条"
        :disabled="!c.pagination.enabled"
      />
    </section>

    <section class="card">
      <h2 class="card-title">关键词过滤</h2>
      <p class="card-desc">命中关键词的评论会折叠正文并留下提示，点击即可临时展开，不删除任何内容。</p>
      <Toggle v-model="c.keywordFilter.enabled" label="启用评论过滤" />
      <ListEditor
        v-model="c.keywordFilter.keywords"
        label="过滤关键词"
        placeholder="例如：引战、广告、抄袭"
        :disabled="!c.keywordFilter.enabled"
      />
      <Toggle
        v-model="c.keywordFilter.useRegex"
        label="使用正则匹配"
        :disabled="!c.keywordFilter.enabled"
      />
    </section>

    <section class="card">
      <h2 class="card-title">时间戳跳转</h2>
      <p class="card-desc">评论里的 mm:ss / h:mm:ss 会自动变成可点击链接，点击后播放器定位到对应时间。</p>
      <Toggle v-model="c.timestampJump" label="启用时间戳跳转" />
    </section>
  </div>
</template>
