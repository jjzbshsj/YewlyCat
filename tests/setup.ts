/**
 * Node 20 缺少 Map.groupBy（Node 21+），而 Vitest 5 的错误报告器会用到它。
 * 这里做最小 polyfill，保证测试失败时能看到真实错误而不是报告器崩溃。
 */
const G = globalThis as unknown as {
  Map: MapConstructor & { groupBy?: unknown };
  Object: ObjectConstructor & { groupBy?: unknown };
};

if (typeof G.Map.groupBy !== 'function') {
  (G.Map as unknown as Record<string, unknown>).groupBy = function groupBy<T>(
    items: Iterable<T>,
    callback: (item: T) => unknown,
  ): Map<unknown, T[]> {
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

if (typeof G.Object.groupBy !== 'function') {
  (G.Object as unknown as Record<string, unknown>).groupBy = function groupBy<T>(
    items: Iterable<T>,
    callback: (item: T) => PropertyKey,
  ): Record<PropertyKey, T[]> {
    const result: Record<PropertyKey, T[]> = Object.create(null);
    for (const item of items) {
      const key = callback(item);
      (result[key] ??= []).push(item);
    }
    return result;
  };
}
