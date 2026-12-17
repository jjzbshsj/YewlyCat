/**
 * 配置持久化：chrome.storage.local 读写 + 变更订阅 + 导入导出。
 * 所有页面（content / popup / options）共用这一层。
 */
import { DEFAULT_SETTINGS, normalizeSettings, parseImportedSettings, type Settings } from './settings';

const SETTINGS_KEY = 'yewlycat:settings';

export async function getSettings(): Promise<Settings> {
  const raw = await browser.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(raw?.[SETTINGS_KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: normalizeSettings(settings) });
}

/** 读-改-写，避免多页面同时改配置时互相覆盖 */
export async function updateSettings(mutator: (draft: Settings) => void): Promise<Settings> {
  const current = await getSettings();
  const draft = structuredClone(current);
  mutator(draft);
  const next = normalizeSettings(draft);
  await saveSettings(next);
  return next;
}

export function onSettingsChanged(callback: (settings: Settings) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local' || !(SETTINGS_KEY in changes)) return;
    callback(normalizeSettings(changes[SETTINGS_KEY]?.newValue));
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

export async function resetSettings(): Promise<Settings> {
  const next = normalizeSettings(DEFAULT_SETTINGS);
  await saveSettings(next);
  return next;
}

export async function importSettingsJson(text: string): Promise<Settings> {
  const settings = parseImportedSettings(text);
  await saveSettings(settings);
  return settings;
}
