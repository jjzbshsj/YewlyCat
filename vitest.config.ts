import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// Node 20 的 Map.groupBy 缺失会让 Vitest 5 的错误报告器直接崩掉，这里在主进程补一个
const mapCtor = Map as unknown as { groupBy?: unknown };
if (typeof mapCtor.groupBy !== 'function') {
  mapCtor.groupBy = function groupBy<T>(items: Iterable<T>, callback: (item: T) => unknown): Map<unknown, T[]> {
    const result = new Map<unknown, T[]>();
    for (const item of items) {
      const key = callback(item);
      const group = result.get(key);
      if (group) group.push(item);
      else result.set(key, [item]);
    }
    return result;
  };
}

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
  },
});
