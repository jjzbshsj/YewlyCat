import { defineStore } from 'pinia';
import { toRaw } from 'vue';
import { DEFAULT_SETTINGS, normalizeSettings, toExportObject, type Settings } from '@/lib/settings';
import { getSettings, importSettingsJson, resetSettings, saveSettings } from '@/lib/storage';

const snapshot = (data: Settings): string => JSON.stringify(data);

export const useSettingsStore = defineStore('settings', {
  state: () => ({
    data: normalizeSettings(DEFAULT_SETTINGS),
    loaded: false,
    saving: false,
    savedAt: 0,
    /** 最近一次成功写入存储时的配置快照，用于判断"是否有未保存更改" */
    savedSnapshot: '',
  }),
  getters: {
    isDirty(state): boolean {
      return state.loaded && snapshot(state.data) !== state.savedSnapshot;
    },
  },
  actions: {
    async load(): Promise<void> {
      const loaded = await getSettings();
      this.data = loaded;
      this.savedSnapshot = snapshot(loaded);
      this.loaded = true;
    },
    /**
     * 保存到 storage。
     * 注意：data 是 Pinia 的响应式 Proxy，structuredClone 无法克隆 Proxy，
     * 必须先 toRaw，否则会抛 DataCloneError，设置根本不会落盘。
     */
    async persist(): Promise<void> {
      if (!this.loaded || this.saving) return;
      this.saving = true;
      try {
        const raw = structuredClone(toRaw(this.data)) as Settings;
        const json = snapshot(raw);
        await saveSettings(raw);
        this.savedSnapshot = json;
        this.savedAt = Date.now();
      } finally {
        this.saving = false;
      }
    },
    /** 放弃未保存修改，重新从存储读取 */
    async discard(): Promise<void> {
      const loaded = await getSettings();
      this.data = loaded;
      this.savedSnapshot = snapshot(loaded);
    },
    async reset(): Promise<void> {
      const next = await resetSettings();
      this.data = next;
      this.savedSnapshot = snapshot(next);
      this.savedAt = Date.now();
    },
    async importText(text: string): Promise<void> {
      const next = await importSettingsJson(text);
      this.data = next;
      this.savedSnapshot = snapshot(next);
      this.savedAt = Date.now();
    },
    /** 导出当前界面上的配置（包含尚未保存的修改），避免导出的文件与所见不一致 */
    async exportText(): Promise<string> {
      const raw = structuredClone(toRaw(this.data)) as Settings;
      return JSON.stringify(toExportObject(raw), null, 2);
    },
    /** 其他页面（popup / 另一标签页）改了配置时同步过来；本地有未保存修改则不覆盖 */
    syncExternal(next: Settings): void {
      if (!this.loaded || this.isDirty) return;
      this.data = next;
      this.savedSnapshot = snapshot(next);
    },
  },
});
