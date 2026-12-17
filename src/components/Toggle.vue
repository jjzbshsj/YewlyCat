<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  label: string;
  description?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

function onChange(event: Event): void {
  emit('update:modelValue', (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <div class="row" :class="{ 'row-disabled': disabled }">
    <div class="row-text">
      <div class="row-label">{{ label }}</div>
      <div v-if="description" class="row-desc">{{ description }}</div>
    </div>
    <label class="sw">
      <input
        type="checkbox"
        :checked="modelValue"
        :disabled="disabled"
        :aria-label="label"
        @change="onChange"
      />
      <span class="track" />
    </label>
  </div>
</template>

<style scoped>
.sw {
  position: relative;
  display: inline-flex;
  width: 38px;
  height: 22px;
  flex: 0 0 auto;
}

.sw input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.track {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: #2c313a;
  transition: background 160ms ease;
  cursor: pointer;
}

.track::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 160ms ease;
}

.sw input:checked + .track {
  background: var(--yc-accent);
}

.sw input:checked + .track::after {
  transform: translateX(16px);
}

.sw input:focus-visible + .track {
  outline: 2px solid var(--yc-accent);
  outline-offset: 2px;
}

.sw input:disabled + .track {
  cursor: not-allowed;
}
</style>
