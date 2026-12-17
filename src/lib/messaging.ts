import type { DiagnosticReport } from './diagnostics';
import { MESSAGE } from './diagnostics';

export async function openOptions(tab: 'general' | 'diagnostics' = 'general'): Promise<void> {
  try {
    await browser.runtime.sendMessage({ type: MESSAGE.openOptions, tab });
  } catch (error) {
    console.warn('[YewlyCat] 无法打开设置页', error);
  }
}

/**
 * 候选标签页：优先当前标签页，其次任何 YouTube 标签页。
 * 这样设置页自己处于激活状态时，也能读到后台 YouTube 页的诊断信息。
 */
async function candidateTabIds(): Promise<number[]> {
  const ids: number[] = [];
  try {
    const [active] = await browser.tabs.query({ active: true, currentWindow: true });
    if (active?.id) ids.push(active.id);
  } catch {
    /* ignore */
  }
  try {
    const tabs = await browser.tabs.query({ url: ['https://www.youtube.com/*'] });
    for (const tab of tabs) {
      if (tab.id && !ids.includes(tab.id)) ids.push(tab.id);
    }
  } catch {
    /* ignore */
  }
  return ids;
}

export async function requestDiagnostics(): Promise<DiagnosticReport | null> {
  for (const tabId of await candidateTabIds()) {
    try {
      const report = (await browser.tabs.sendMessage(tabId, {
        type: MESSAGE.collectDiagnostics,
      })) as DiagnosticReport | null;
      if (report) return report;
    } catch {
      /* 该标签页没有内容脚本，继续尝试下一个 */
    }
  }
  return null;
}

export async function clearWatchedRecords(): Promise<boolean> {
  for (const tabId of await candidateTabIds()) {
    try {
      const result = (await browser.tabs.sendMessage(tabId, { type: MESSAGE.clearWatched })) as
        | { ok?: boolean }
        | undefined;
      if (result?.ok) return true;
    } catch {
      /* 继续尝试 */
    }
  }
  return false;
}
