import { DEFAULT_SETTINGS, normalizeSettings } from '@/lib/settings';
import { MESSAGE } from '@/lib/diagnostics';
import { getSettings, saveSettings } from '@/lib/storage';

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async (details) => {
    const existing = await getSettings().catch(() => null);
    if (!existing) {
      await saveSettings(normalizeSettings(DEFAULT_SETTINGS));
    }
    if (details.reason === 'install') {
      await browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
    }
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const type = (message as { type?: string } | undefined)?.type;
    if (type === MESSAGE.openOptions) {
      browser.runtime.openOptionsPage();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === 'open-settings') {
      void browser.runtime.openOptionsPage();
    }
  });
});
