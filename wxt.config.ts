import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  publicDir: 'public',
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: 'YewlyCat',
    description: 'YouTube 增强层：倍速记忆、Shorts 屏蔽、音量均衡、环境光、评论增强、界面增密。',
    version: '0.5.0',
    minimum_chrome_version: '111',
    permissions: ['storage', 'unlimitedStorage'],
    host_permissions: ['https://www.youtube.com/*'],
    action: {
      default_title: 'YewlyCat',
    },
    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
    commands: {
      'open-settings': {
        suggested_key: { default: 'Alt+Shift+Y' },
        description: '打开 YewlyCat 设置中心',
      },
    },
  },
  webExt: {
    chromiumArgs: ['--user-data-dir=./.wxt/chrome-data'],
  },
});
