/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const store: Record<string, unknown> = {};
const changeListeners: Array<(changes: Record<string, unknown>, area: string) => void> = [];

const fakeBrowser = {
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: store[key] })),
      set: vi.fn(async (value: Record<string, unknown>) => {
        Object.assign(store, value);
      }),
    },
    onChanged: {
      addListener: (listener: (changes: Record<string, unknown>, area: string) => void) => {
        changeListeners.push(listener);
      },
      removeListener: (listener: (changes: Record<string, unknown>, area: string) => void) => {
        const index = changeListeners.indexOf(listener);
        if (index >= 0) changeListeners.splice(index, 1);
      },
    },
  },
  runtime: {
    getManifest: () => ({ version: '0.5.0' }),
    getURL: (path: string) => path,
    sendMessage: vi.fn(async () => ({ ok: true })),
    openOptionsPage: vi.fn(async () => undefined),
  },
  tabs: {
    query: vi.fn(async () => []),
    sendMessage: vi.fn(async () => null),
    create: vi.fn(async () => ({})),
  },
  commands: {
    onCommand: { addListener: vi.fn() },
  },
};

vi.stubGlobal('browser', fakeBrowser);

describe('Options 设置页', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    store['yewlycat:settings'] = undefined;
    fakeBrowser.storage.local.set.mockClear();
  });

  it('渲染六个分类并默认打开播放器面板', async () => {
    const { default: Options } = await import('@/entrypoints/options/Options.vue');
    const wrapper = mount(Options);
    await flushPromises();

    const tabs = wrapper.findAll('.nav-btn');
    expect(tabs).toHaveLength(6);
    expect(tabs[0].classes()).toContain('active');
    expect(wrapper.text()).toContain('倍速记忆');
    expect(wrapper.text()).toContain('音量均衡');
  });

  it('切换分类后渲染对应面板', async () => {
    const { default: Options } = await import('@/entrypoints/options/Options.vue');
    const wrapper = mount(Options);
    await flushPromises();

    const tabs = wrapper.findAll('.nav-btn');
    await tabs[1].trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Shorts 屏蔽');

    await tabs[4].trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('页面内快捷键');

    await tabs[5].trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('配置备份');
  });

  it('开关点击后写入 Pinia 状态', async () => {
    const { default: Options } = await import('@/entrypoints/options/Options.vue');
    const { useSettingsStore } = await import('@/stores/settings');
    const wrapper = mount(Options);
    await flushPromises();

    const settings = useSettingsStore();
    const before = settings.data.player.speedMemory.enabled;
    const input = wrapper.find('.sw input');
    expect(input.exists()).toBe(true);
    await input.setValue(!before);
    expect(settings.data.player.speedMemory.enabled).toBe(!before);
  });

  it('点击底部保存按钮后配置落盘，重新打开仍为开启', async () => {
    const { default: Options } = await import('@/entrypoints/options/Options.vue');
    const { useSettingsStore } = await import('@/stores/settings');
    const wrapper = mount(Options);
    await flushPromises();

    const row = wrapper.findAll('.row').find((item) => item.text().includes('启用环境光'));
    expect(row).toBeTruthy();
    await row!.find('input[type="checkbox"]').setValue(true);

    const settings = useSettingsStore();
    expect(settings.data.player.ambientLight.enabled).toBe(true);
    expect(settings.isDirty).toBe(true);

    await wrapper.find('.savebar .btn-primary').trigger('click');
    await flushPromises();

    const stored = store['yewlycat:settings'] as { player: { ambientLight: { enabled: boolean } } };
    expect(stored.player.ambientLight.enabled).toBe(true);
    expect(settings.isDirty).toBe(false);
    expect(wrapper.find('.savebar').text()).toContain('已保存');

    wrapper.unmount();
    setActivePinia(createPinia());

    const reopened = mount(Options);
    await flushPromises();
    const reopenedRow = reopened.findAll('.row').find((item) => item.text().includes('启用环境光'));
    const input = reopenedRow!.find('input[type="checkbox"]').element as HTMLInputElement;
    expect(input.checked).toBe(true);
    reopened.unmount();
  });

  it('导入非法配置时抛出可读错误', async () => {
    const { useSettingsStore } = await import('@/stores/settings');
    const settings = useSettingsStore();
    await expect(settings.importText('{"foo":1}')).rejects.toThrow(/YewlyCat/);
  });
});
