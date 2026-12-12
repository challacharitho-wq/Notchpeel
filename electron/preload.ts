import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  DisplayInfo,
  ScriptItem,
  FileParseResult,
  AIScriptGenerateRequest,
  AIChatMessage,
  AIProvider,
} from '../src/types';

const electronAPI = {
  // Settings
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', settings),
  resetSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:reset'),

  // Displays & Notch Window
  getDisplays: (): Promise<DisplayInfo[]> => ipcRenderer.invoke('notch:getDisplays'),
  moveNotchToDisplay: (displayId: number): Promise<void> =>
    ipcRenderer.invoke('notch:moveToDisplay', displayId),
  snapNotchToCenter: (): Promise<void> => ipcRenderer.invoke('notch:snapCenter'),
  setNotchBounds: (bounds: { width?: number; height?: number; x?: number; y?: number }): Promise<void> =>
    ipcRenderer.invoke('notch:setBounds', bounds),
  setNotchCollapsed: (collapsed: boolean): Promise<void> =>
    ipcRenderer.invoke('notch:setCollapsed', collapsed),
  setNotchState: (state: 'pill' | 'peek' | 'prompter'): Promise<void> =>
    ipcRenderer.invoke('notch:setState', state),
  setContentProtection: (enable: boolean): Promise<void> =>
    ipcRenderer.invoke('notch:setContentProtection', enable),
  setClickThrough: (enable: boolean): Promise<void> =>
    ipcRenderer.invoke('notch:setClickThrough', enable),
  setMouseIgnore: (ignore: boolean): void => {
    ipcRenderer.send('notch:setMouseIgnore', ignore);
  },
  setWindowOpacity: (opacity: number): Promise<void> =>
    ipcRenderer.invoke('notch:setOpacity', opacity),
  hideNotch: (): Promise<void> => ipcRenderer.invoke('notch:hide'),
  showNotch: (): Promise<void> => ipcRenderer.invoke('notch:show'),
  openSettingsWindow: (): Promise<void> => ipcRenderer.invoke('settings:open'),
  closeSettingsWindow: (): Promise<void> => ipcRenderer.invoke('settings:close'),
  quitApp: (): Promise<void> => ipcRenderer.invoke('app:quit'),

  // API Key Management (safeStorage)
  saveApiKey: (provider: AIProvider, key: string): Promise<boolean> =>
    ipcRenderer.invoke('ai:saveKey', provider, key),
  hasApiKey: (provider: AIProvider): Promise<boolean> =>
    ipcRenderer.invoke('ai:hasKey', provider),

  // Scripts Library
  getScripts: (): Promise<ScriptItem[]> => ipcRenderer.invoke('scripts:get'),
  saveScript: (script: ScriptItem): Promise<ScriptItem> =>
    ipcRenderer.invoke('scripts:save', script),
  deleteScript: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('scripts:delete', id),
  setActiveScript: (id: string): Promise<string> =>
    ipcRenderer.invoke('scripts:setActive', id),

  // File Upload & Parsing
  openFileDialog: (): Promise<string | null> =>
    ipcRenderer.invoke('file:openDialog'),
  parseFile: (filePath: string): Promise<FileParseResult> =>
    ipcRenderer.invoke('file:parse', filePath),

  // AI Generation & Chat
  generateAIScript: (req: AIScriptGenerateRequest): Promise<string> =>
    ipcRenderer.invoke('ai:generate', req),
  sendAIChat: (messages: AIChatMessage[]): Promise<string> =>
    ipcRenderer.invoke('ai:chat', messages),

  // Global events & Shortcuts
  onShortcut: (callback: (action: string) => void) => {
    const handler = (_event: any, action: string) => callback(action);
    ipcRenderer.on('shortcut:triggered', handler);
    return () => ipcRenderer.removeListener('shortcut:triggered', handler);
  },
  onSettingsUpdated: (callback: (settings: AppSettings) => void) => {
    const handler = (_event: any, settings: AppSettings) => callback(settings);
    ipcRenderer.on('settings:updated', handler);
    return () => ipcRenderer.removeListener('settings:updated', handler);
  },
  onScriptsUpdated: (callback: (scripts: ScriptItem[]) => void) => {
    const handler = (_event: any, scripts: ScriptItem[]) => callback(scripts);
    ipcRenderer.on('scripts:updated', handler);
    return () => ipcRenderer.removeListener('scripts:updated', handler);
  },
  onActiveScriptUpdated: (callback: (id: string) => void) => {
    const handler = (_event: any, id: string) => callback(id);
    ipcRenderer.on('scripts:activeUpdated', handler);
    return () => ipcRenderer.removeListener('scripts:activeUpdated', handler);
  },
  onDisplayChanged: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('display:changed', handler);
    return () => ipcRenderer.removeListener('display:changed', handler);
  },
};

export type ElectronAPI = typeof electronAPI;

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
