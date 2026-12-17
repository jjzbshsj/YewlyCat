import type { Logger } from '@/lib/log';
import type { PageType } from '@/lib/navigate';
import type { ModuleKey, Settings } from '@/lib/settings';

export interface ModuleContext {
  settings: Settings;
  page: PageType;
  url: URL;
  log: Logger;
  /** 模块向诊断面板补充一句话说明 */
  setNote: (note: string) => void;
}

export interface YcModule {
  init(ctx: ModuleContext): void | Promise<void>;
  destroy(): void | Promise<void>;
}

export interface ModuleDef {
  id: string;
  label: string;
  scope: ModuleKey | 'core';
  /** 不填表示所有页面都运行 */
  pages?: PageType[];
  enabled: (settings: Settings) => boolean;
  create: () => YcModule;
}
