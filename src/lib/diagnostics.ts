import type { ModuleKey } from './settings';
import type { PageType } from './navigate';
import type { SelectorStatEntry } from './selectors';

export type ModuleState = 'running' | 'error' | 'skipped';

export interface ModuleDiagnostic {
  id: string;
  label: string;
  scope: ModuleKey | 'core';
  state: ModuleState;
  /** 初始化耗时（ms） */
  ms: number;
  error?: string;
  note?: string;
}

export interface DiagnosticReport {
  href: string;
  page: PageType;
  at: number;
  modules: ModuleDiagnostic[];
  bridge: {
    ready: boolean;
    latencyMs: number;
    lastError?: string;
  };
  selectors: SelectorStatEntry[];
  settingsVersion: number;
  player: {
    videoId?: string;
    rate?: number;
    volume?: number;
    drm?: boolean;
  } | null;
}

export const MESSAGE = {
  openOptions: 'yc:open-options',
  collectDiagnostics: 'yc:collect-diagnostics',
  clearWatched: 'yc:clear-watched',
} as const;
