<script setup lang="ts">
import { computed, ref } from 'vue';
import { bindingFromEvent, detectConflict, prettyBinding } from '@/lib/shortcuts';

const props = defineProps<{
  modelValue: string;
  label: string;
  description?: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: string]; conflict: [message: string] }>();

const recording = ref(false);
const conflict = computed(() => detectConflict(props.modelValue));

function onKeydown(event: KeyboardEvent): void {
  if (!recording.value) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Escape') {
    recording.value = false;
    return;
  }
  const binding = bindingFromEvent(event);
  if (!binding) return;

  const found = detectConflict(binding);
  if (found) {
    const kind = found.kind === 'browser' ? '浏览器' : 'YouTube 原生';
    emit('conflict', `${prettyBinding(binding)} 与${kind}快捷键冲突（${found.label}），已拒绝保存`);
    recording.value = false;
    return;
  }
  emit('update:modelValue', binding);
  recording.value = false;
}

function onBlur(): void {
  recording.value = false;
}
</script>

<template>
  <div class="row">
    <div class="row-text">
      <div class="row-label">{{ label }}</div>
      <div v-if="description" class="row-desc">{{ description }}</div>
      <div v-if="conflict" class="row-desc" style="color: #ffc86b">
        与{{ conflict.kind === 'browser' ? '浏览器' : 'YouTube 原生' }}快捷键冲突：{{ conflict.label }}
      </div>
    </div>
    <button
      type="button"
      class="btn key"
      :class="{ recording }"
      :aria-label="`修改 ${label} 快捷键`"
      @click="recording = true"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      {{ recording ? '按下按键…' : prettyBinding(modelValue) }}
    </button>
  </div>
</template>

<style scoped>
.key {
  min-width: 132px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

.key.recording {
  border-color: var(--yc-accent);
  color: var(--yc-accent);
  background: var(--yc-accent-soft);
}
</style>
