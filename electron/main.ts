import {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  globalShortcut,
  Tray,
  Menu,
  nativeImage,
  dialog,
  safeStorage,
} from 'electron';
import path from 'path';
import fs from 'fs';
import https from 'https';
import zlib from 'zlib';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import type {
  AppSettings,
  DisplayInfo,
  ScriptItem,
  FileParseResult,
  AIScriptGenerateRequest,
  AIChatMessage,
  AIProvider,
} from '../src/types';

let notchWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let notchMode: 'pill' | 'peek' | 'prompter' = 'pill';
let isNotchCollapsed = true;

// Storage Paths
const userDataPath = app.getPath('userData');
const settingsFilePath = path.join(userDataPath, 'notch-settings.json');
const scriptsFilePath = path.join(userDataPath, 'notch-scripts.json');
const keysFilePath = path.join(userDataPath, 'notch-keys.enc');

// Default Settings
const defaultSettings: AppSettings = {
  notch: {
    width: 580,
    height: 195,
    preset: 'medium',
    cornerRadius: 24,
    opacity: 0.96,
    brightness: 1.0,
    bgColor: '#000000',
    fontColor: '#f8fafc',
    highlightColor: '#38bdf8',
    fontFamily: 'Inter',
    fontSize: 22,
    fontWeight: 'medium',
    lineSpacing: 1.6,
    letterSpacing: 0.5,
    visibleLines: 3,
    mirrorMode: 'none',
    contentProtection: true,
    clickThrough: false,
    dockPosition: 'top-center',
  },
  prompter: {
    scrollSpeed: 4,
    countdownSeconds: 3,
    voiceFollowEnabled: false,
    readingWpm: 140,
    cueMarkersEnabled: true,
    autoRestartOnEnd: false,
  },
  ai: {
    provider: 'gemini',
    model: 'gemini-1.5-flash',
    targetDurationMinutes: 3,
    tone: 'casual',
    audience: 'general audience',
    language: 'English',
  },
  shortcuts: {
    panic: 'CommandOrControl+Shift+Escape',
    quit: 'CommandOrControl+Shift+Q',
    showHide: 'CommandOrControl+H',
    playPause: 'CommandOrControl+Alt+Space',
    scrollDown: 'Alt+Down',
    scrollUp: 'Alt+Up',
    speedUp: 'CommandOrControl+Shift+Up',
    speedDown: 'CommandOrControl+Shift+Down',
    dimUp: 'Alt+=',
    dimDown: 'Alt+-',
    openSettings: 'CommandOrControl+Shift+S',
  },
  autoLaunch: false,
  theme: 'dark',
};

// Settings Persistence
function loadSettings(): AppSettings {
  try {
    if (fs.existsSync(settingsFilePath)) {
      const data = fs.readFileSync(settingsFilePath, 'utf-8');
      const loaded = JSON.parse(data);

      // Sanitize dangerous bare global shortcuts that would intercept normal typing
      if (loaded.shortcuts) {
        if (loaded.shortcuts.playPause === 'Space') loaded.shortcuts.playPause = 'CommandOrControl+Alt+Space';
        if (loaded.shortcuts.scrollDown === 'Down') loaded.shortcuts.scrollDown = 'Alt+Down';
        if (loaded.shortcuts.scrollUp === 'Up') loaded.shortcuts.scrollUp = 'Alt+Up';
        if (loaded.shortcuts.panic === 'Escape') loaded.shortcuts.panic = 'CommandOrControl+Shift+Escape';
      }

      return {
        ...defaultSettings,
        ...loaded,
        notch: { ...defaultSettings.notch, ...(loaded.notch || {}) },
        prompter: { ...defaultSettings.prompter, ...(loaded.prompter || {}) },
        ai: { ...defaultSettings.ai, ...(loaded.ai || {}) },
        shortcuts: { ...defaultSettings.shortcuts, ...(loaded.shortcuts || {}) },
      };
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
  return defaultSettings;
}

function saveSettingsToDisk(settings: AppSettings) {
  try {
    fs.mkdirSync(userDataPath, { recursive: true });
    fs.writeFileSync(settingsFilePath, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
}

// API Keys Encryption
function getApiKeys(): Record<string, string> {
  try {
    if (fs.existsSync(keysFilePath)) {
      const encBuffer = fs.readFileSync(keysFilePath);
      if (safeStorage.isEncryptionAvailable()) {
        const decrypted = safeStorage.decryptString(encBuffer);
        return JSON.parse(decrypted);
      } else {
        const decoded = Buffer.from(encBuffer).toString('utf-8');
        return JSON.parse(decoded);
      }
    }
  } catch (e) {
    console.error('Error reading API keys:', e);
  }
  return {};
}

function storeApiKey(provider: AIProvider, key: string) {
  try {
    fs.mkdirSync(userDataPath, { recursive: true });
    const keys = getApiKeys();
    keys[provider] = key;
    const jsonStr = JSON.stringify(keys);
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(jsonStr);
      fs.writeFileSync(keysFilePath, encrypted);
    } else {
      fs.writeFileSync(keysFilePath, Buffer.from(jsonStr, 'utf-8'));
    }
    return true;
  } catch (e) {
    console.error('Error saving API key:', e);
    return false;
  }
}

// Scripts Persistence
function loadScripts(): ScriptItem[] {
  try {
    if (fs.existsSync(scriptsFilePath)) {
      return JSON.parse(fs.readFileSync(scriptsFilePath, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to load scripts:', err);
  }
  return [
    {
      id: 'demo-welcome',
      title: 'Welcome to Notch Teleprompter',
      content:
        '[LOOK AT CAMERA]\n' +
        'Welcome to Notch! This is your high-precision teleprompter overlay, docked right under your webcam.\n\n' +
        '[PAUSE 2s]\n' +
        'Because the notch sits directly at the top bezel of your display, your eyes naturally line up with the camera lens.\n\n' +
        'You can press Space to play or pause, and use your Up and Down arrow keys to manually scroll at any time.\n\n' +
        '[SMILE]\n' +
        'Try pressing Ctrl+Shift+S to open your sleek Customization Panel. You can adjust line count, font size, dimming, and configure AI script generation.\n\n' +
        '[SLIDE 2]\n' +
        'Hit Escape at any moment if you need an instant panic hide. Enjoy presenting with total confidence!',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: ['Tutorial', 'Welcome'],
    },
  ];
}

function saveScriptsToDisk(scripts: ScriptItem[]) {
  try {
    fs.mkdirSync(userDataPath, { recursive: true });
    fs.writeFileSync(scriptsFilePath, JSON.stringify(scripts, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save scripts:', err);
  }
}

let currentSettings = loadSettings();

// Helper to calculate Notch positioning on selected monitor
function getTargetDisplay(): Electron.Display {
  const displays = screen.getAllDisplays();
  if (currentSettings.notch.selectedDisplayId) {
    const matched = displays.find((d) => d.id === currentSettings.notch.selectedDisplayId);
    if (matched) return matched;
  }
  return screen.getPrimaryDisplay();
}

function calculateNotchBounds(mode: 'pill' | 'peek' | 'prompter' = notchMode) {
  const display = getTargetDisplay();
  let width = currentSettings.notch.width;
  let height = currentSettings.notch.height;

  // Size window tightly to the visible notch + 14px concave ear wing on each side
  if (mode === 'pill') {
    width = 288; // 260px pill + 14px left/right ear wings
    height = 38; // 36px pill + 2px border
  } else if (mode === 'peek') {
    width = 418; // 390px peek card + 14px left/right ear wings
    height = 84; // 82px card + 2px border
  } else {
    width = currentSettings.notch.width + 28;
    height = currentSettings.notch.height;
  }

  if (currentSettings.notch.dockPosition === 'custom' && currentSettings.notch.customX !== undefined) {
    // Clamp to visible screen bounds so the pill can never get lost off-screen
    const minX = display.bounds.x;
    const maxX = Math.max(minX, display.bounds.x + display.bounds.width - width);
    const minY = display.bounds.y;
    const maxY = Math.max(minY, display.bounds.y + display.bounds.height - height);
    return {
      x: Math.round(Math.min(maxX, Math.max(minX, currentSettings.notch.customX))),
      y: Math.round(Math.min(maxY, Math.max(minY, currentSettings.notch.customY ?? display.bounds.y))),
      width,
      height,
    };
  }

  // Top-center docked flush with top bezel
  const x = Math.round(display.bounds.x + (display.bounds.width - width) / 2);
  const y = display.bounds.y;

  return { x, y, width, height };
}

// Window Creation
function createNotchWindow() {
  const bounds = calculateNotchBounds(notchMode);

  notchWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });

  // Windows stays always on top across all apps
  notchWindow.setAlwaysOnTop(true, 'floating');
  notchWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // Content Protection (hidden from screen recording, Zoom, OBS, Teams)
  if (currentSettings.notch.contentProtection) {
    notchWindow.setContentProtection(true);
  }

  // Click through (manual mode only; transparent padding passes through dynamically)
  if (currentSettings.notch.clickThrough) {
    notchWindow.setIgnoreMouseEvents(true, { forward: true });
  }

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    notchWindow.loadURL(`${devUrl}#overlay`);
  } else {
    notchWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'overlay' });
  }

  notchWindow.on('closed', () => {
    notchWindow = null;
  });
}

function createSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (settingsWindow.isMinimized()) settingsWindow.restore();
    settingsWindow.show();
    settingsWindow.moveTop();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 980,
    height: 740,
    minWidth: 800,
    minHeight: 600,
    title: 'Notch Studio & Settings',
    frame: true,
    show: true,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    settingsWindow.loadURL(`${devUrl}#settings`);
  } else {
    settingsWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'settings' });
  }

  settingsWindow.show();
  settingsWindow.setAlwaysOnTop(true);
  settingsWindow.moveTop();
  settingsWindow.focus();
  setTimeout(() => {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.setAlwaysOnTop(false);
    }
  }, 150);

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

// Tray icon
function createTray() {
  // 16x16 icon generation buffer (aesthetic dark rounded notch icon)
  const iconBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAZElEQVQ4T2NkoBAwUqifYdQACi64du3a' +
    'f2Q5RkaG/yA+E5r5YDUg8+AG4DUA2Y1wA9DdSDQA2Y0wA9DdSDQA2Y1wA9DdSCyAbkCg/j+w/gdmwO' +
    '///zF8gO4eYgG67qEBdD24nEKV4wAAjBFFfUo/d5AAAAAASUVORK5CYII=';
  const img = nativeImage.createFromBuffer(Buffer.from(iconBase64, 'base64'));

  tray = new Tray(img);
  tray.setToolTip('Notch Teleprompter');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show / Hide Notch',
      click: () => {
        if (!notchWindow) {
          createNotchWindow();
        } else if (notchWindow.isVisible()) {
          notchWindow.hide();
        } else {
          notchWindow.show();
        }
      },
    },
    {
      label: 'Play / Pause Prompter',
      click: () => {
        notchWindow?.webContents.send('shortcut:triggered', 'playPause');
      },
    },
    { type: 'separator' },
    {
      label: 'Open Settings Studio',
      click: () => createSettingsWindow(),
    },
    {
      label: 'Toggle Click-Through Mode',
      click: () => {
        currentSettings.notch.clickThrough = !currentSettings.notch.clickThrough;
        saveSettingsToDisk(currentSettings);
        notchWindow?.setIgnoreMouseEvents(currentSettings.notch.clickThrough, { forward: true });
        notchWindow?.webContents.send('settings:updated', currentSettings);
        settingsWindow?.webContents.send('settings:updated', currentSettings);
      },
    },
    {
      label: 'Snap Notch to Center',
      click: () => snapNotchToCenter(),
    },
    { type: 'separator' },
    {
      label: 'Quit Notch',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (notchWindow && notchWindow.isVisible()) {
      notchWindow.focus();
    } else {
      createSettingsWindow();
    }
  });
}

function snapNotchToCenter() {
  currentSettings.notch.dockPosition = 'top-center';
  delete currentSettings.notch.customX;
  delete currentSettings.notch.customY;
  saveSettingsToDisk(currentSettings);

  if (notchWindow) {
    const bounds = calculateNotchBounds();
    notchWindow.setBounds(bounds);
  }
}

function isSafeGlobalShortcut(accelerator: string): boolean {
  if (!accelerator || typeof accelerator !== 'string') return false;
  const lower = accelerator.trim().toLowerCase();
  const dangerousBareKeys = [
    'space', 'up', 'down', 'left', 'right', 'escape', 'esc',
    'tab', 'enter', 'return', 'backspace', 'delete', 'home', 'end', 'pageup', 'pagedown'
  ];
  if (dangerousBareKeys.includes(lower) || lower.length === 1) {
    return false;
  }
  return /(commandorcontrol|ctrl|control|alt|shift|meta|super)/i.test(accelerator);
}

// Global Shortcuts Registration
function registerShortcuts() {
  globalShortcut.unregisterAll();
  const sc = currentSettings.shortcuts;

  // Panic Instant Close / Hide (only if safe modifier-backed shortcut)
  if (sc.panic && isSafeGlobalShortcut(sc.panic)) {
    try {
      globalShortcut.register(sc.panic, () => {
        if (notchWindow && notchWindow.isVisible()) {
          notchWindow.hide();
        }
      });
    } catch (e) {
      console.warn('Could not register panic key:', sc.panic);
    }
  }

  // Full Quit
  if (sc.quit && isSafeGlobalShortcut(sc.quit)) {
    try {
      globalShortcut.register(sc.quit, () => {
        app.quit();
      });
    } catch (e) {}
  }

  // Toggle Show / Hide
  if (sc.showHide && isSafeGlobalShortcut(sc.showHide)) {
    try {
      globalShortcut.register(sc.showHide, () => {
        if (!notchWindow) {
          createNotchWindow();
        } else if (notchWindow.isVisible()) {
          notchWindow.hide();
        } else {
          notchWindow.show();
        }
      });
    } catch (e) {}
  }

  // Open Settings
  if (sc.openSettings && isSafeGlobalShortcut(sc.openSettings)) {
    try {
      globalShortcut.register(sc.openSettings, () => {
        createSettingsWindow();
      });
    } catch (e) {}
  }

  // Teleprompter actions (strictly guarded by isSafeGlobalShortcut)
  const actions: Array<[string, string]> = [
    [sc.playPause, 'playPause'],
    [sc.scrollUp, 'scrollUp'],
    [sc.scrollDown, 'scrollDown'],
    [sc.speedUp, 'speedUp'],
    [sc.speedDown, 'speedDown'],
    [sc.dimUp, 'dimUp'],
    [sc.dimDown, 'dimDown'],
  ];

  for (const [key, action] of actions) {
    if (key && isSafeGlobalShortcut(key)) {
      try {
        globalShortcut.register(key, () => {
          notchWindow?.webContents.send('shortcut:triggered', action);
        });
      } catch (e) {
        console.warn(`Could not register shortcut ${key} for ${action}`);
      }
    }
  }
}

// IPC Registration
function setupIPC() {
  // Settings
  ipcMain.handle('settings:get', () => currentSettings);

  ipcMain.handle('settings:save', (_event, newSettings: Partial<AppSettings>) => {
    currentSettings = {
      ...currentSettings,
      ...newSettings,
      notch: { ...currentSettings.notch, ...(newSettings.notch || {}) },
      prompter: { ...currentSettings.prompter, ...(newSettings.prompter || {}) },
      ai: { ...currentSettings.ai, ...(newSettings.ai || {}) },
      shortcuts: { ...currentSettings.shortcuts, ...(newSettings.shortcuts || {}) },
    };
    saveSettingsToDisk(currentSettings);

    try {
      app.setLoginItemSettings({ openAtLogin: !!currentSettings.autoLaunch });
    } catch (e) {}

    // Apply immediate changes to notchWindow (opacity handled in CSS to prevent double-dimming)
    if (notchWindow && !notchWindow.isDestroyed()) {
      notchWindow.setContentProtection(currentSettings.notch.contentProtection);
      notchWindow.setIgnoreMouseEvents(currentSettings.notch.clickThrough, { forward: true });
      notchWindow.setOpacity(1.0);

      const bounds = calculateNotchBounds();
      notchWindow.setBounds(bounds);
    }

    registerShortcuts();

    // Broadcast update to all windows
    notchWindow?.webContents.send('settings:updated', currentSettings);
    settingsWindow?.webContents.send('settings:updated', currentSettings);

    return currentSettings;
  });

  ipcMain.handle('settings:reset', () => {
    currentSettings = { ...defaultSettings };
    saveSettingsToDisk(currentSettings);
    registerShortcuts();
    snapNotchToCenter();
    notchWindow?.webContents.send('settings:updated', currentSettings);
    settingsWindow?.webContents.send('settings:updated', currentSettings);
    return currentSettings;
  });

  // Displays
  ipcMain.handle('notch:getDisplays', () => {
    const displays = screen.getAllDisplays();
    const primary = screen.getPrimaryDisplay();
    return displays.map((d) => ({
      id: d.id,
      bounds: d.bounds,
      workArea: d.workArea,
      scaleFactor: d.scaleFactor,
      isPrimary: d.id === primary.id,
      label: `Display ${d.id} (${d.bounds.width}x${d.bounds.height}) ${d.id === primary.id ? '[Primary]' : ''}`,
    }));
  });

  ipcMain.handle('notch:moveToDisplay', (_event, displayId: number) => {
    currentSettings.notch.selectedDisplayId = displayId;
    currentSettings.notch.dockPosition = 'top-center';
    saveSettingsToDisk(currentSettings);

    if (notchWindow) {
      const bounds = calculateNotchBounds();
      notchWindow.setBounds(bounds);
    }
  });

  ipcMain.handle('notch:snapCenter', () => {
    snapNotchToCenter();
  });

  ipcMain.handle('notch:setBounds', (_event, bounds: { width?: number; height?: number; x?: number; y?: number }) => {
    if (!notchWindow) return;
    const current = notchWindow.getBounds();
    const updated = {
      x: bounds.x ?? current.x,
      y: bounds.y ?? current.y,
      width: bounds.width ?? current.width,
      height: bounds.height ?? current.height,
    };
    notchWindow.setBounds(updated);
    if (bounds.x !== undefined || bounds.y !== undefined) {
      currentSettings.notch.dockPosition = 'custom';
      currentSettings.notch.customX = updated.x;
      currentSettings.notch.customY = updated.y;
      saveSettingsToDisk(currentSettings);
    }
  });

  ipcMain.handle('notch:setState', (_event, state: 'pill' | 'peek' | 'prompter') => {
    notchMode = state;
    isNotchCollapsed = state === 'pill';
    if (notchWindow) {
      const bounds = calculateNotchBounds(state);
      notchWindow.setBounds(bounds);
    }
  });

  ipcMain.handle('notch:setCollapsed', (_event, collapsed: boolean) => {
    notchMode = collapsed ? 'pill' : 'prompter';
    isNotchCollapsed = collapsed;
    if (notchWindow) {
      const bounds = calculateNotchBounds(notchMode);
      notchWindow.setBounds(bounds);
    }
  });

  ipcMain.handle('notch:setContentProtection', (_event, enable: boolean) => {
    currentSettings.notch.contentProtection = enable;
    saveSettingsToDisk(currentSettings);
    notchWindow?.setContentProtection(enable);
  });

  ipcMain.handle('notch:setClickThrough', (_event, enable: boolean) => {
    currentSettings.notch.clickThrough = enable;
    saveSettingsToDisk(currentSettings);
    notchWindow?.setIgnoreMouseEvents(enable, { forward: true });
  });

  // Dynamic hover-based click-through for transparent margins around visible notch
  ipcMain.on('notch:setMouseIgnore', (_event, ignore: boolean) => {
    if (!notchWindow || notchWindow.isDestroyed()) return;
    if (currentSettings.notch.clickThrough) {
      notchWindow.setIgnoreMouseEvents(true, { forward: true });
      return;
    }
    notchWindow.setIgnoreMouseEvents(ignore, { forward: true });
  });

  ipcMain.handle('notch:setOpacity', (_event, opacity: number) => {
    currentSettings.notch.opacity = Math.max(0.1, Math.min(1.0, opacity));
    saveSettingsToDisk(currentSettings);
    notchWindow?.setOpacity(1.0);
    notchWindow?.webContents.send('settings:updated', currentSettings);
    settingsWindow?.webContents.send('settings:updated', currentSettings);
  });

  ipcMain.handle('notch:hide', () => {
    notchWindow?.hide();
  });

  ipcMain.handle('notch:show', () => {
    notchWindow?.show();
  });

  ipcMain.handle('settings:open', () => {
    createSettingsWindow();
  });

  ipcMain.handle('settings:close', () => {
    settingsWindow?.close();
  });

  ipcMain.handle('app:quit', () => {
    app.quit();
  });

  // API Key management
  ipcMain.handle('ai:saveKey', (_event, provider: AIProvider, key: string) => {
    return storeApiKey(provider, key);
  });

  ipcMain.handle('ai:hasKey', (_event, provider: AIProvider) => {
    const keys = getApiKeys();
    return !!(keys[provider] && keys[provider].trim().length > 0);
  });

  // Scripts
  ipcMain.handle('scripts:get', () => loadScripts());

  ipcMain.handle('scripts:save', (_event, script: ScriptItem) => {
    const scripts = loadScripts();
    const index = scripts.findIndex((s) => s.id === script.id);
    const savedScript =
      index >= 0
        ? { ...script, updatedAt: Date.now() }
        : { ...script, createdAt: script.createdAt || Date.now(), updatedAt: Date.now() };
    if (index >= 0) {
      scripts[index] = savedScript;
    } else {
      scripts.unshift(savedScript);
    }
    saveScriptsToDisk(scripts);

    notchWindow?.webContents.send('scripts:updated', scripts);
    settingsWindow?.webContents.send('scripts:updated', scripts);
    return savedScript;
  });

  ipcMain.handle('scripts:delete', (_event, id: string) => {
    const scripts = loadScripts().filter((s) => s.id !== id);
    saveScriptsToDisk(scripts);

    notchWindow?.webContents.send('scripts:updated', scripts);
    settingsWindow?.webContents.send('scripts:updated', scripts);

    if (currentSettings.activeScriptId === id) {
      const nextId = scripts[0]?.id || '';
      currentSettings.activeScriptId = nextId;
      saveSettingsToDisk(currentSettings);
      notchWindow?.webContents.send('scripts:activeUpdated', nextId);
      settingsWindow?.webContents.send('scripts:activeUpdated', nextId);
    }
    return true;
  });

  ipcMain.handle('scripts:setActive', (_event, id: string) => {
    currentSettings.activeScriptId = id;
    saveSettingsToDisk(currentSettings);
    notchWindow?.webContents.send('scripts:activeUpdated', id);
    settingsWindow?.webContents.send('scripts:activeUpdated', id);
    return id;
  });

  // File Ingestion
  ipcMain.handle('file:openDialog', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Script or Presentation File',
      properties: ['openFile'],
      filters: [
        { name: 'Supported Files', extensions: ['txt', 'md', 'docx', 'pptx', 'pdf'] },
        { name: 'Presentations', extensions: ['pptx'] },
        { name: 'Word Documents', extensions: ['docx'] },
        { name: 'Text & Markdown', extensions: ['txt', 'md'] },
        { name: 'PDF Documents', extensions: ['pdf'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('file:parse', async (_event, filePath: string): Promise<FileParseResult> => {
    const ext = path.extname(filePath).toLowerCase();
    const title = path.basename(filePath, ext);

    if (ext === '.txt' || ext === '.md') {
      const content = fs.readFileSync(filePath, 'utf-8');
      return { title, content };
    }

    if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: filePath });
      return { title, content: result.value };
    }

    if (ext === '.pptx') {
      const buffer = fs.readFileSync(filePath);
      const zip = await JSZip.loadAsync(buffer);
      const slides: Array<{ slideNumber: number; title?: string; body: string; notes?: string }> = [];

      // Find all slide XML files
      const slideFiles = Object.keys(zip.files)
        .filter((f) => f.startsWith('ppt/slides/slide') && f.endsWith('.xml'))
        .sort((a, b) => {
          const numA = parseInt(a.replace(/\D/g, '')) || 0;
          const numB = parseInt(b.replace(/\D/g, '')) || 0;
          return numA - numB;
        });

      for (let i = 0; i < slideFiles.length; i++) {
        const slideName = slideFiles[i];
        const slideXml = await zip.files[slideName].async('text');

        // Extract slide text tags <a:t>...</a:t>
        const textMatches = slideXml.match(/<a:t[^>]*>(.*?)<\/a:t>/g) || [];
        const extractedTexts = textMatches.map((m) => m.replace(/<[^>]+>/g, '').trim()).filter(Boolean);

        const slideTitle = extractedTexts[0] || `Slide ${i + 1}`;
        const slideBody = extractedTexts.slice(1).join('\n') || extractedTexts.join('\n');

        // Check notes slide
        let notesText = '';
        const notesFileName = `ppt/notesSlides/notesSlide${i + 1}.xml`;
        if (zip.files[notesFileName]) {
          const notesXml = await zip.files[notesFileName].async('text');
          const notesMatches = notesXml.match(/<a:t[^>]*>(.*?)<\/a:t>/g) || [];
          notesText = notesMatches
            .map((m) => m.replace(/<[^>]+>/g, '').trim())
            .filter((t) => !t.match(/^\d+$/)) // filter out slide page numbers
            .join(' ');
        }

        slides.push({
          slideNumber: i + 1,
          title: slideTitle,
          body: slideBody,
          notes: notesText,
        });
      }

      // Combine into unified prompter script format
      const combined = slides
        .map(
          (s) =>
            `[SLIDE ${s.slideNumber}: ${s.title}]\n` +
            (s.notes ? `[SPEAKER NOTE: ${s.notes}]\n` : '') +
            `${s.body}\n`
        )
        .join('\n\n');

      return { title, content: combined, slides };
    }

    if (ext === '.pdf') {
      const buf = fs.readFileSync(filePath);
      const raw = buf.toString('latin1');
      const extractedParts: string[] = [];

      // Decompress FlateDecode streams in PDF and extract text operators
      const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
      let match: RegExpExecArray | null;
      while ((match = streamRegex.exec(raw)) !== null) {
        const streamBytes = Buffer.from(match[1], 'latin1');
        let decoded = '';
        try {
          decoded = zlib.inflateSync(streamBytes).toString('latin1');
        } catch {
          decoded = match[1];
        }
        // Extract text inside (...) Tj or [...] TJ
        const tjMatches = decoded.match(/\(([^()]*)\)\s*Tj/g) || [];
        for (const tj of tjMatches) {
          const inner = tj.replace(/^\(/, '').replace(/\)\s*Tj$/, '');
          if (inner.trim()) extractedParts.push(inner);
        }
        const tjArrayMatches = decoded.match(/\[(.*?)\]\s*TJ/g) || [];
        for (const arr of tjArrayMatches) {
          const strings = arr.match(/\(([^()]*)\)/g) || [];
          const line = strings.map((s) => s.slice(1, -1)).join('');
          if (line.trim()) extractedParts.push(line);
        }
      }

      // Fallback for uncompressed PDF text
      if (extractedParts.length === 0) {
        const plainMatches = raw.match(/\(([^()]{2,})\)\s*Tj/g) || [];
        for (const m of plainMatches) {
          extractedParts.push(m.replace(/^\(/, '').replace(/\)\s*Tj$/, ''));
        }
      }

      const cleaned = extractedParts
        .join(' ')
        .replace(/\\n/g, '\n')
        .replace(/\\([()\\])/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();

      return {
        title,
        content: cleaned || `[Imported PDF: ${path.basename(filePath)}]\n\n(No selectable text found — this PDF may be scanned/image-only.)`,
      };
    }

    throw new Error(`Unsupported file format: ${ext}`);
  });

  // AI Generation & Chat via HTTP requests
  ipcMain.handle('ai:generate', async (_event, req: AIScriptGenerateRequest) => {
    const keys = getApiKeys();
    const provider = currentSettings.ai.provider;
    const apiKey = keys[provider];

    if (!apiKey) {
      throw new Error(`No API key provided for ${provider}. Please enter your API key in Settings.`);
    }

    const systemPrompt =
      `You are an expert executive speechwriter and teleprompter script coach. ` +
      `Your task is to convert raw presentation slides, notes, or documents into a spoken-style, engaging teleprompter script.\n` +
      `- Target duration: ${req.targetDurationMinutes} minutes (~${req.targetDurationMinutes * 140} words).\n` +
      `- Tone: ${req.tone}.\n` +
      `- Audience: ${req.audience}.\n` +
      `- Language: ${req.language}.\n` +
      `- Format: Natural conversational language, short punchy sentences.\n` +
      `- Incorporate cue markers such as [LOOK AT CAMERA], [PAUSE 2s], [SMILE], [EMPHASIZE], and [SLIDE X] at appropriate presentation moments.\n` +
      `- Do not include markdown headers or meta commentary outside the script. Return only the teleprompter-ready script.`;

    const userPrompt = `Here is the source content:\n\n${req.extractedContent}`;

    return await callAIProvider(provider, apiKey, systemPrompt, userPrompt);
  });

  ipcMain.handle('ai:chat', async (_event, messages: AIChatMessage[]) => {
    const keys = getApiKeys();
    const provider = currentSettings.ai.provider;
    const apiKey = keys[provider];

    if (!apiKey) {
      throw new Error(`No API key configured for ${provider}. Open Settings to add your key.`);
    }

    const systemPrompt =
      `You are an AI Teleprompter Assistant. You help presenters refine, shorten, expand, polish, or rewrite scripts. ` +
      `Keep responses directly applicable to teleprompter speaking, preserving helpful cues like [PAUSE] or [LOOK AT CAMERA].`;

    const conversation = messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
    return await callAIProvider(provider, apiKey, systemPrompt, conversation);
  });
}

// Universal AI Caller
async function callAIProvider(
  provider: AIProvider,
  apiKey: string,
  systemPrompt: string,
  prompt: string
): Promise<string> {
  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const payload = {
      contents: [
        {
          role: 'user',
          parts: [{ text: `${systemPrompt}\n\n${prompt}` }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 2500,
      },
    };

    const res = await postJson(url, {}, payload);
    const text = res?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('No response text returned from Gemini API.');
    return text;
  }

  if (provider === 'openai') {
    const url = 'https://api.openai.com/v1/chat/completions';
    const payload = {
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
    };

    const res = await postJson(url, { Authorization: `Bearer ${apiKey}` }, payload);
    const text = res?.choices?.[0]?.message?.content;
    if (!text) throw new Error('No response text returned from OpenAI API.');
    return text;
  }

  if (provider === 'anthropic') {
    const url = 'https://api.anthropic.com/v1/messages';
    const payload = {
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 3000,
      system: systemPrompt,
      messages: [{ role: 'user', content: prompt }],
    };

    const res = await postJson(
      url,
      {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      payload
    );
    const text = res?.content?.[0]?.text;
    if (!text) throw new Error('No response text returned from Anthropic API.');
    return text;
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}

function postJson(urlStr: string, customHeaders: Record<string, string>, body: any): Promise<any> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(urlStr);
    const postData = JSON.stringify(body);

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
        ...customHeaders,
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(parsed?.error?.message || parsed?.error || `HTTP ${res.statusCode}: ${data}`));
          } else {
            resolve(parsed);
          }
        } catch (e) {
          reject(new Error(`Failed to parse response: ${data}`));
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.write(postData);
    req.end();
  });
}

// App lifecycle
app.whenReady().then(() => {
  setupIPC();
  createNotchWindow();
  createTray();
  registerShortcuts();

  // Watch for display resolution/connection changes
  screen.on('display-metrics-changed', () => {
    if (notchWindow && currentSettings.notch.dockPosition === 'top-center') {
      const bounds = calculateNotchBounds();
      notchWindow.setBounds(bounds);
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createNotchWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Keep app active in system tray unless user explicitly exits
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
