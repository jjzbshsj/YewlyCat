<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = defineProps<{
  modelValue: string[];
  label: string;
  description?: string;
  placeholder?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>();

const text = ref(props.modelValue.join('\n'));
const count = computed(() => text.value.split('\n').filter((line) => line.trim()).length);

watch(
  () => props.modelValue,
  (value) => {
    const next = value.join('\n');
    if (next !== text.value) text.value = next;
  },
);

function onBlur(): void {
  const lines = text.value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(lines));
  text.value = unique.join('\n');
  emit('update:modelValue', unique);
}
</script>

<template>
  <div class="field">
    <div class="field-label">
      <span>{{ label }}</span>
      <span class="hint">（{{ count }} 条）</span>
    </div>
    <div v-if="description" class="hint" style="margin-bottom: 8px">{{ description }}</div>
    <textarea
      v-model="text"
      class="textarea"
      spellcheck="false"
      :placeholder="placeholder ?? '每行一条'"
      :disabled="disabled"
      @blur="onBlur"
    />
  </div>
</template>
