import React, { useState, useEffect } from 'react';
import type { AppSettings, ScriptItem } from './types';
import { NotchOverlay } from './components/NotchOverlay';
import { SettingsStudio } from './components/SettingsStudio';

const defaultFallbackSettings: AppSettings = {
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
    panic: 'Escape',
    quit: 'CommandOrControl+Shift+Q',
    showHide: 'CommandOrControl+H',
    playPause: 'Space',
    scrollDown: 'Down',
    scrollUp: 'Up',
    speedUp: 'CommandOrControl+Shift+Up',
    speedDown: 'CommandOrControl+Shift+Down',
    dimUp: 'Alt+=',
    dimDown: 'Alt+-',
    openSettings: 'CommandOrControl+Shift+S',
  },
  autoLaunch: false,
  theme: 'dark',
};

export const App: React.FC = () => {
  const [viewMode, setViewMode] = useState<'overlay' | 'settings'>(() =>
    (window.location.hash || '').toLowerCase().includes('settings') ? 'settings' : 'overlay'
  );
  const [settings, setSettings] = useState<AppSettings>(defaultFallbackSettings);
  const [scripts, setScripts] = useState<ScriptItem[]>([]);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);

  // Read URL Hash to switch between Notch Overlay and Settings Studio
  useEffect(() => {
    const handleHash = () => {
      const hash = (window.location.hash || '').toLowerCase();
      if (hash.includes('settings')) {
        setViewMode('settings');
      } else {
        setViewMode('overlay');
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Load Settings and Scripts from Electron Main
  useEffect(() => {
    if (window.electronAPI) {
      Promise.all([
        window.electronAPI.getSettings(),
        window.electronAPI.getScripts(),
      ]).then(([s, sc]) => {
        if (s) setSettings(s);
        if (sc && sc.length > 0) {
          setScripts(sc);
          const preferredId = s?.activeScriptId && sc.some((item) => item.id === s.activeScriptId)
            ? s.activeScriptId
            : sc[0].id;
          setActiveScriptId(preferredId);
        }
      });

      const cleanupSettings = window.electronAPI.onSettingsUpdated((newSettings) => {
        setSettings(newSettings);
      });

      const cleanupScripts = window.electronAPI.onScriptsUpdated?.((updatedScripts) => {
        setScripts(updatedScripts);
      });

      const cleanupActive = window.electronAPI.onActiveScriptUpdated?.((id) => {
        setActiveScriptId(id);
      });

      return () => {
        cleanupSettings?.();
        cleanupScripts?.();
        cleanupActive?.();
      };
    }
  }, []);

  // Update Settings
  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    if (window.electronAPI) {
      const updated = await window.electronAPI.saveSettings(partial);
      setSettings(updated);
    } else {
      setSettings((prev) => ({
        ...prev,
        ...partial,
        notch: { ...prev.notch, ...(partial.notch || {}) },
        prompter: { ...prev.prompter, ...(partial.prompter || {}) },
        ai: { ...prev.ai, ...(partial.ai || {}) },
      }));
    }
  };

  // Reset Settings
  const handleResetSettings = async () => {
    if (window.electronAPI) {
      const def = await window.electronAPI.resetSettings();
      setSettings(def);
    } else {
      setSettings(defaultFallbackSettings);
    }
  };

  // Save Script
  const handleSaveScript = async (script: ScriptItem) => {
    if (window.electronAPI) {
      await window.electronAPI.saveScript(script);
      const all = await window.electronAPI.getScripts();
      setScripts(all);
    } else {
      setScripts((prev) => {
        const idx = prev.findIndex((s) => s.id === script.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = script;
          return next;
        }
        return [script, ...prev];
      });
    }
  };

  // Delete Script
  const handleDeleteScript = async (id: string) => {
    if (window.electronAPI) {
      await window.electronAPI.deleteScript(id);
      const all = await window.electronAPI.getScripts();
      setScripts(all);
      if (activeScriptId === id && all.length > 0) {
        setActiveScriptId(all[0].id);
      }
    } else {
      setScripts((prev) => prev.filter((s) => s.id !== id));
    }
  };

  // Select Active Script (synced across all windows)
  const handleSelectActiveScript = async (id: string) => {
    setActiveScriptId(id);
    if (window.electronAPI?.setActiveScript) {
      await window.electronAPI.setActiveScript(id);
    }
  };

  // Paste text directly into Notch -> immediately save as active script & persist
  const handlePasteScript = async (rawText: string) => {
    const content = rawText.trim();
    if (!content) return;
    const firstLine = content.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || 'Pasted Script';
    const title = firstLine.length > 36 ? firstLine.slice(0, 36).trim() + '…' : firstLine;
    const pastedScript: ScriptItem = {
      id: 'script-paste-' + Date.now(),
      title,
      content,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: ['Pasted'],
    };
    await handleSaveScript(pastedScript);
    await handleSelectActiveScript(pastedScript.id);
  };

  // Open Settings Window
  const handleOpenSettings = () => {
    window.electronAPI?.openSettingsWindow();
  };

  if (viewMode === 'settings') {
    return (
      <SettingsStudio
        settings={settings}
        scripts={scripts}
        activeScriptId={activeScriptId}
        onUpdateSettings={handleUpdateSettings}
        onResetSettings={handleResetSettings}
        onSaveScript={handleSaveScript}
        onDeleteScript={handleDeleteScript}
        onSelectActiveScript={handleSelectActiveScript}
      />
    );
  }

  return (
    <NotchOverlay
      settings={settings}
      scripts={scripts}
      activeScriptId={activeScriptId}
      onUpdateSettings={handleUpdateSettings}
      onOpenSettings={handleOpenSettings}
      onPasteScript={handlePasteScript}
    />
  );
};
