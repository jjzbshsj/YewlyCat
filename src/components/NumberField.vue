<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: number;
    label: string;
    description?: string;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    disabled?: boolean;
  }>(),
  { min: 0, max: 10000, step: 1 },
);

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

function onChange(event: Event): void {
  const raw = Number((event.target as HTMLInputElement).value);
  if (!Number.isFinite(raw)) return;
  const clamped = Math.min(props.max, Math.max(props.min, raw));
  (event.target as HTMLInputElement).value = String(clamped);
  emit('update:modelValue', clamped);
}
</script>

<template>
  <div class="row" :class="{ 'row-disabled': disabled }">
    <div class="row-text">
      <div class="row-label">{{ label }}</div>
      <div v-if="description" class="row-desc">{{ description }}</div>
    </div>
    <div class="row-control">
      <input
        class="input num"
        type="number"
        :value="modelValue"
        :min="min"
        :max="max"
        :step="step"
        :disabled="disabled"
        :aria-label="label"
        @change="onChange"
      />
      <span v-if="unit" class="unit">{{ unit }}</span>
    </div>
  </div>
</template>
