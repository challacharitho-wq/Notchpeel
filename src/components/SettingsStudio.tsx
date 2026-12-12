import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Sliders,
  FileText,
  Sparkles,
  Keyboard,
  Monitor,
  Eye,
  Shield,
  Upload,
  Plus,
  Trash2,
  Copy,
  Check,
  Send,
  Save,
  RotateCcw,
  Palette,
  Type,
  Layout,
  Play,
  Clock,
  Layers,
  FileCheck,
  AlertCircle,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  Maximize2,
} from 'lucide-react';
import type {
  AppSettings,
  ScriptItem,
  DisplayInfo,
  AIProvider,
  PresetSize,
  AIChatMessage,
} from '../types';
import { calculateScriptMetrics } from '../utils/textParser';

interface SettingsStudioProps {
  settings: AppSettings;
  scripts: ScriptItem[];
  activeScriptId: string | null;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onSaveScript: (script: ScriptItem) => void;
  onDeleteScript: (id: string) => void;
  onSelectActiveScript: (id: string) => void;
}

export const SettingsStudio: React.FC<SettingsStudioProps> = ({
  settings,
  scripts,
  activeScriptId,
  onUpdateSettings,
  onResetSettings,
  onSaveScript,
  onDeleteScript,
  onSelectActiveScript,
}) => {
  const [activeTab, setActiveTab] = useState<'appearance' | 'prompter' | 'library' | 'ai' | 'shortcuts'>(
    'appearance'
  );

  // Displays
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);

  // Script editor state
  const [editingScript, setEditingScript] = useState<ScriptItem | null>(null);
  const saveDebounceRef = useRef<NodeJS.Timeout | null>(null);

  const scheduleScriptSave = (updated: ScriptItem, immediate = false) => {
    setEditingScript(updated);
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    if (immediate) {
      Promise.resolve(onSaveScript(updated)).then(() => onSelectActiveScript(updated.id));
      return;
    }
    saveDebounceRef.current = setTimeout(() => {
      onSaveScript(updated);
    }, 250);
  };

  // AI State
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [isKeySaving, setIsKeySaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateSuccess, setGenerateSuccess] = useState<string | null>(null);

  // AI Chat state
  const [chatMessages, setChatMessages] = useState<AIChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello. I am your Notch speech assistant. You can ask me to revise, shorten, expand, add speaking cues, or tune the cadence of your script.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  useEffect(() => {
    window.electronAPI?.getDisplays().then((d) => setDisplays(d || []));
    window.electronAPI?.hasApiKey(settings.ai.provider).then((has) => setHasSavedKey(has));
  }, [settings.ai.provider]);

  useEffect(() => {
    if (scripts.length > 0 && !editingScript) {
      const active = scripts.find((s) => s.id === activeScriptId) || scripts[0];
      setEditingScript({ ...active });
    }
  }, [scripts, activeScriptId]);

  const editorMetrics = useMemo(() => {
    if (!editingScript) return { wordCount: 0, charCount: 0, estimatedTime: '0:00' };
    return calculateScriptMetrics(editingScript.content, settings.prompter.readingWpm);
  }, [editingScript?.content, settings.prompter.readingWpm]);

  const handleCreateNewScript = async () => {
    const newScript: ScriptItem = {
      id: 'script-' + Date.now(),
      title: 'Untitled Presentation',
      content: '[LOOK AT CAMERA]\nStart drafting your spoken teleprompter script...',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: ['Draft'],
    };
    await onSaveScript(newScript);
    setEditingScript(newScript);
    await onSelectActiveScript(newScript.id);
  };

  const insertCue = (cueText: string) => {
    if (!editingScript) return;
    const newContent = `${editingScript.content}\n\n[${cueText}]\n`;
    const updated = { ...editingScript, content: newContent };
    setEditingScript(updated);
    onSaveScript(updated);
  };

  const handleImportFile = async () => {
    try {
      const filePath = await window.electronAPI?.openFileDialog();
      if (!filePath) return;

      const parsed = await window.electronAPI?.parseFile(filePath);
      if (parsed) {
        const importedScript: ScriptItem = {
          id: 'script-' + Date.now(),
          title: parsed.title || 'Imported Presentation',
          content: parsed.content,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          tags: ['Imported'],
        };
        await onSaveScript(importedScript);
        setEditingScript(importedScript);
        await onSelectActiveScript(importedScript.id);
        setActiveTab('library');
      }
    } catch (err: any) {
      alert(`Error parsing file: ${err.message}`);
    }
  };

  const handleSaveApiKey = async () => {
    if (!apiKeyInput.trim()) return;
    setIsKeySaving(true);
    try {
      await window.electronAPI?.saveApiKey(settings.ai.provider, apiKeyInput.trim());
      setHasSavedKey(true);
      setApiKeyInput('');
      alert(`API key for ${settings.ai.provider.toUpperCase()} saved securely in Windows Credential Store.`);
    } catch (err: any) {
      alert(`Error saving key: ${err.message}`);
    } finally {
      setIsKeySaving(false);
    }
  };

  const handleGenerateAIScript = async () => {
    if (!editingScript?.content) {
      setGenerateError('Please select or upload content to convert into a script.');
      return;
    }
    setIsGenerating(true);
    setGenerateError(null);
    setGenerateSuccess(null);

    try {
      const result = await window.electronAPI?.generateAIScript({
        extractedContent: editingScript.content,
        targetDurationMinutes: settings.ai.targetDurationMinutes,
        tone: settings.ai.tone,
        audience: settings.ai.audience,
        language: settings.ai.language,
        includeSlideMarkers: true,
      });

      if (result) {
        const aiScript: ScriptItem = {
          id: 'script-ai-' + Date.now(),
          title: `Spoken: ${editingScript.title}`,
          content: result,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          tags: ['AI-Spoken', settings.ai.tone],
        };
        onSaveScript(aiScript);
        setEditingScript(aiScript);
        onSelectActiveScript(aiScript.id);
        setGenerateSuccess('Teleprompter script successfully generated and loaded.');
      }
    } catch (err: any) {
      setGenerateError(err.message || 'Failed to generate script. Check your API key.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendChat = async () => {
    if (!chatInput.trim() || isChatLoading) return;
    const userMsg: AIChatMessage = { role: 'user', content: chatInput.trim() };
    const newChatList = [...chatMessages, userMsg];
    setChatMessages(newChatList);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const response = await window.electronAPI?.sendAIChat(newChatList);
      if (response) {
        setChatMessages((prev) => [...prev, { role: 'assistant', content: response }]);
      }
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Error: ${err.message}. Please verify your API key in Settings.`,
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleSetPresetSize = (preset: PresetSize) => {
    let width = 580;
    let height = 195;
    if (preset === 'small') {
      width = 460;
      height = 150;
    } else if (preset === 'medium') {
      width = 580;
      height = 195;
    } else if (preset === 'large') {
      width = 720;
      height = 250;
    }
    onUpdateSettings({
      notch: { ...settings.notch, preset, width, height },
    });
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#000000] text-[#f5f5f7] select-none overflow-hidden font-sans">
      {/* Cupertino Top Bar */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/[0.08] bg-[#0d0d0f]/90 backdrop-blur-2xl">
        <div className="flex items-center space-x-3">
          <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.12] flex items-center justify-center">
            {/* Minimalist Notch Icon */}
            <div className="w-4 h-2 rounded-b-sm bg-white" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
              Notch <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/[0.1] text-white/70 font-mono">Peek</span>
            </h1>
          </div>
        </div>

        {/* macOS Style Segmented Control */}
        <div className="flex items-center p-0.5 rounded-xl bg-white/[0.06] border border-white/[0.08]">
          <button
            onClick={() => setActiveTab('appearance')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'appearance'
                ? 'bg-white text-black shadow-sm font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Sliders size={13} />
            <span>Appearance</span>
          </button>

          <button
            onClick={() => setActiveTab('prompter')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'prompter'
                ? 'bg-white text-black shadow-sm font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Play size={13} />
            <span>Teleprompter</span>
          </button>

          <button
            onClick={() => setActiveTab('library')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'library'
                ? 'bg-white text-black shadow-sm font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <FileText size={13} />
            <span>Scripts</span>
          </button>

          <button
            onClick={() => setActiveTab('ai')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'ai'
                ? 'bg-white text-black shadow-sm font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Sparkles size={13} />
            <span>AI Coach</span>
          </button>

          <button
            onClick={() => setActiveTab('shortcuts')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'shortcuts'
                ? 'bg-white text-black shadow-sm font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Keyboard size={13} />
            <span>Shortcuts</span>
          </button>
        </div>

        {/* Action: Open Notch */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => window.electronAPI?.showNotch()}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-white/90 shadow transition"
          >
            <Maximize2 size={12} />
            <span>Show Notch</span>
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 overflow-y-auto p-6 bg-[#000000]">
        {/* TAB 1: APPEARANCE */}
        {activeTab === 'appearance' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto">
            {/* Left Column: Notch Controls */}
            <div className="lg:col-span-7 space-y-5">
              {/* Size & Presets */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                    <Layout size={14} className="text-white/70" />
                    Notch Sizing & Presets
                  </h3>
                  <span className="text-xs text-white/50 font-mono">
                    {settings.notch.width}px × {settings.notch.height}px
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {(['small', 'medium', 'large', 'custom'] as PresetSize[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => handleSetPresetSize(p)}
                      className={`py-2 px-3 rounded-xl text-xs font-medium capitalize border transition ${
                        settings.notch.preset === p
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <div className="space-y-3 pt-1">
                  <div>
                    <div className="flex justify-between text-xs text-white/60 mb-1">
                      <span>Width</span>
                      <span className="font-mono">{settings.notch.width}px</span>
                    </div>
                    <input
                      type="range"
                      min={380}
                      max={980}
                      value={settings.notch.width}
                      onChange={(e) =>
                        onUpdateSettings({
                          notch: {
                            ...settings.notch,
                            width: Number(e.target.value),
                            preset: 'custom',
                          },
                        })
                      }
                      className="w-full accent-white"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-white/60 mb-1">
                      <span>Height</span>
                      <span className="font-mono">{settings.notch.height}px</span>
                    </div>
                    <input
                      type="range"
                      min={120}
                      max={350}
                      value={settings.notch.height}
                      onChange={(e) =>
                        onUpdateSettings({
                          notch: {
                            ...settings.notch,
                            height: Number(e.target.value),
                            preset: 'custom',
                          },
                        })
                      }
                      className="w-full accent-white"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-white/60 mb-1">
                      <span>Corner Radius</span>
                      <span className="font-mono">{settings.notch.cornerRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={36}
                      value={settings.notch.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          notch: { ...settings.notch, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-white"
                    />
                  </div>
                </div>
              </div>

              {/* Typography */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-4">
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <Type size={14} className="text-white/70" />
                  Typography & Reading Cadence
                </h3>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-white/60 mb-1.5">Font Family</label>
                    <select
                      value={settings.notch.fontFamily}
                      onChange={(e) =>
                        onUpdateSettings({
                          notch: { ...settings.notch, fontFamily: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-white/30"
                    >
                      <option value="Inter">SF Pro / Inter (Clean Modern)</option>
                      <option value="Poppins">Poppins (Apple Rounded)</option>
                      <option value="Roboto Mono">Roboto Mono (Presenter Pro)</option>
                      <option value="OpenDyslexic">OpenDyslexic (High Legibility)</option>
                      <option value="system-ui">System UI</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1.5">Font Size</label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="range"
                        min={14}
                        max={36}
                        value={settings.notch.fontSize}
                        onChange={(e) =>
                          onUpdateSettings({
                            notch: { ...settings.notch, fontSize: Number(e.target.value) },
                          })
                        }
                        className="w-full accent-white"
                      />
                      <span className="text-xs font-mono text-white/80 w-10 text-right">
                        {settings.notch.fontSize}px
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-1">
                  <div>
                    <div className="flex justify-between text-xs text-white/60 mb-1">
                      <span>Line Spacing</span>
                      <span className="font-mono">{settings.notch.lineSpacing}x</span>
                    </div>
                    <input
                      type="range"
                      min={1.2}
                      max={2.4}
                      step={0.1}
                      value={settings.notch.lineSpacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          notch: { ...settings.notch, lineSpacing: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-white"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-white/60 mb-1">
                      <span>Letter Spacing</span>
                      <span className="font-mono">{settings.notch.letterSpacing}px</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={3}
                      step={0.5}
                      value={settings.notch.letterSpacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          notch: { ...settings.notch, letterSpacing: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-white"
                    />
                  </div>
                </div>
              </div>

              {/* Dimming & Colors */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-4">
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <Palette size={14} className="text-white/70" />
                  Glass Opacity & Tone
                </h3>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Text Color</label>
                    <div className="flex items-center space-x-2 bg-white/[0.03] p-1.5 rounded-xl border border-white/[0.08]">
                      <input
                        type="color"
                        value={settings.notch.fontColor}
                        onChange={(e) =>
                          onUpdateSettings({
                            notch: { ...settings.notch, fontColor: e.target.value },
                          })
                        }
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono">{settings.notch.fontColor}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1">Spotlight Highlight</label>
                    <div className="flex items-center space-x-2 bg-white/[0.03] p-1.5 rounded-xl border border-white/[0.08]">
                      <input
                        type="color"
                        value={settings.notch.highlightColor}
                        onChange={(e) =>
                          onUpdateSettings({
                            notch: { ...settings.notch, highlightColor: e.target.value },
                          })
                        }
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono">{settings.notch.highlightColor}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1">Notch Glass</label>
                    <div className="flex items-center space-x-2 bg-white/[0.03] p-1.5 rounded-xl border border-white/[0.08]">
                      <input
                        type="color"
                        value={settings.notch.bgColor}
                        onChange={(e) =>
                          onUpdateSettings({
                            notch: { ...settings.notch, bgColor: e.target.value },
                          })
                        }
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span className="text-xs font-mono">{settings.notch.bgColor}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-white/60 mb-1">
                    <span>Notch Opacity (Dim level)</span>
                    <span className="font-mono">{Math.round(settings.notch.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.0}
                    step={0.02}
                    value={settings.notch.opacity}
                    onChange={(e) =>
                      onUpdateSettings({
                        notch: { ...settings.notch, opacity: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-white"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Live Notch Peek Preview & Screen Protection */}
            <div className="lg:col-span-5 space-y-5">
              {/* Live Preview */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                    <Eye size={14} className="text-white/70" />
                    Notch Peek Simulation
                  </h3>
                  <span className="text-[10px] text-white/40">Real-time bezel render</span>
                </div>

                {/* Simulated Bezel Screen */}
                <div className="relative w-full h-[220px] rounded-xl bg-[#050507] overflow-hidden border border-white/[0.08] flex flex-col items-center justify-start pt-0 shadow-inner">
                  {/* Top Bezel edge */}
                  <div className="w-full h-1 bg-[#18181b]" />

                  {/* Simulated Notch with concave wings */}
                  <div className="relative flex items-start justify-center mt-0">
                    {/* Left ear */}
                    <svg
                      className="absolute -left-[14px] top-0 w-[14px] h-[14px]"
                      viewBox="0 0 14 14"
                    >
                      <path
                        d="M14 0 H0 C7.732 0 14 6.268 14 14 V0 Z"
                        fill={settings.notch.bgColor || '#000000'}
                      />
                    </svg>

                    {/* Notch body */}
                    <div
                      className="relative flex flex-col items-center justify-between p-3 text-center border-b border-x border-white/10 shadow-2xl transition-all"
                      style={{
                        width: `${Math.min(280, (settings.notch.width / 600) * 240)}px`,
                        height: '110px',
                        backgroundColor: settings.notch.bgColor || '#000000',
                        borderBottomLeftRadius: `${settings.notch.cornerRadius * 0.7}px`,
                        borderBottomRightRadius: `${settings.notch.cornerRadius * 0.7}px`,
                        opacity: settings.notch.opacity,
                        fontFamily: settings.notch.fontFamily,
                      }}
                    >
                      {/* Webcam Aperture */}
                      <div className="w-2.5 h-2.5 rounded-full bg-[#050507] border border-white/20 flex items-center justify-center">
                        <span className="w-1 h-1 rounded-full bg-emerald-400" />
                      </div>

                      <div className="text-[9px] text-white/30 line-through">
                        Past spoken line dimmed
                      </div>
                      <div
                        className="text-[11px] font-semibold my-0.5 tracking-tight"
                        style={{ color: settings.notch.highlightColor || '#ffffff' }}
                      >
                        Maintain natural eye contact with your webcam
                      </div>
                      <div className="text-[9px] text-white/40">
                        Upcoming text appears softly
                      </div>
                    </div>

                    {/* Right ear */}
                    <svg
                      className="absolute -right-[14px] top-0 w-[14px] h-[14px]"
                      viewBox="0 0 14 14"
                    >
                      <path
                        d="M0 0 H14 C6.268 0 0 6.268 0 14 V0 Z"
                        fill={settings.notch.bgColor || '#000000'}
                      />
                    </svg>
                  </div>

                  <p className="absolute bottom-2 text-[10px] text-white/30 font-mono">
                    Centered flush at top display bezel
                  </p>
                </div>
              </div>

              {/* Monitor & Content Protection */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-4">
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <Monitor size={14} className="text-white/70" />
                  Monitors & Privacy Protection
                </h3>

                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Dock to Display</label>
                  <select
                    value={settings.notch.selectedDisplayId || ''}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      onUpdateSettings({
                        notch: { ...settings.notch, selectedDisplayId: id },
                      });
                      window.electronAPI?.moveNotchToDisplay(id);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-white/30"
                  >
                    {displays.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label} {d.isPrimary ? '(Primary)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <div className="flex items-start space-x-2.5">
                    <Shield size={15} className="text-emerald-400 mt-0.5" />
                    <div>
                      <div className="text-xs font-medium text-white">Hide from Screen Recording</div>
                      <div className="text-[11px] text-white/40">
                        Invisible on Zoom, OBS, Teams & screen-sharing.
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.notch.contentProtection}
                    onChange={(e) =>
                      onUpdateSettings({
                        notch: { ...settings.notch, contentProtection: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-white cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <div>
                    <div className="text-xs font-medium text-white">Click-Through Mode</div>
                    <div className="text-[11px] text-white/40">
                      Clicks pass through the notch to underlying windows.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.notch.clickThrough}
                    onChange={(e) =>
                      onUpdateSettings({
                        notch: { ...settings.notch, clickThrough: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-white cursor-pointer"
                  />
                </div>

                <div className="pt-1">
                  <button
                    onClick={onResetSettings}
                    className="w-full py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs text-white/70 hover:text-white transition flex items-center justify-center space-x-1.5"
                  >
                    <RotateCcw size={13} />
                    <span>Reset to Defaults</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TELEPROMPTER */}
        {activeTab === 'prompter' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="p-6 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-6">
              <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                <Play size={14} className="text-white/70" />
                Scrolling Dynamics & Speech Tracking
              </h3>

              <div>
                <div className="flex justify-between text-xs text-white/60 mb-1">
                  <span>Scroll Speed</span>
                  <span className="font-mono text-white font-semibold">
                    {settings.prompter.scrollSpeed}x (~{settings.prompter.scrollSpeed * 10 + 15} px/s)
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={settings.prompter.scrollSpeed}
                  onChange={(e) =>
                    onUpdateSettings({
                      prompter: { ...settings.prompter, scrollSpeed: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-white"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-white/60 mb-1">
                  <span>Countdown before scrolling</span>
                  <span className="font-mono">{settings.prompter.countdownSeconds}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={settings.prompter.countdownSeconds}
                  onChange={(e) =>
                    onUpdateSettings({
                      prompter: { ...settings.prompter, countdownSeconds: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-white"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-white/60 mb-1">
                  <span>Estimated Speaking Pace</span>
                  <span className="font-mono text-white font-semibold">
                    {settings.prompter.readingWpm} Words Per Minute
                  </span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={240}
                  step={5}
                  value={settings.prompter.readingWpm}
                  onChange={(e) =>
                    onUpdateSettings({
                      prompter: { ...settings.prompter, readingWpm: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <div>
                    <div className="text-xs font-medium text-white">Voice-Following Mode</div>
                    <div className="text-[11px] text-white/40">
                      Scrolls to keep pace with your voice.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.prompter.voiceFollowEnabled}
                    onChange={(e) =>
                      onUpdateSettings({
                        prompter: {
                          ...settings.prompter,
                          voiceFollowEnabled: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-white cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <div>
                    <div className="text-xs font-medium text-white">Loop Script</div>
                    <div className="text-[11px] text-white/40">
                      Restarts from the top at script end.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.prompter.autoRestartOnEnd}
                    onChange={(e) =>
                      onUpdateSettings({
                        prompter: {
                          ...settings.prompter,
                          autoRestartOnEnd: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-white cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SCRIPT LIBRARY */}
        {activeTab === 'library' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto h-[calc(100vh-140px)]">
            {/* Left Scripts List */}
            <div className="lg:col-span-4 flex flex-col rounded-2xl bg-[#0f0f12] border border-white/[0.08] overflow-hidden">
              <div className="p-3.5 border-b border-white/[0.08] flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white/80 uppercase tracking-wider">
                  Scripts ({scripts.length})
                </h3>
                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={handleImportFile}
                    className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white text-[11px] font-medium transition"
                    title="Upload PPTX, DOCX, PDF, MD, TXT"
                  >
                    <Upload size={12} />
                    <span>Upload</span>
                  </button>
                  <button
                    onClick={handleCreateNewScript}
                    className="p-1.5 rounded-lg bg-white text-black font-semibold hover:bg-white/90 transition"
                    title="New Script"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {scripts.map((s) => {
                  const isActive = s.id === activeScriptId;
                  const isSelected = editingScript?.id === s.id;
                  const scriptStats = calculateScriptMetrics(s.content, settings.prompter.readingWpm);

                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setEditingScript({ ...s });
                        onSelectActiveScript(s.id);
                      }}
                      className={`p-3 rounded-xl cursor-pointer transition ${
                        isSelected
                          ? 'bg-white/[0.08] border border-white/20'
                          : 'bg-white/[0.02] hover:bg-white/[0.05] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-white truncate max-w-[170px]">
                          {s.title}
                        </span>
                        {isActive && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 font-mono">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-white/40 font-mono">
                        <span>{scriptStats.wordCount} words</span>
                        <span>~{scriptStats.estimatedTime}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Editor */}
            <div className="lg:col-span-8 flex flex-col rounded-2xl bg-[#0f0f12] border border-white/[0.08] overflow-hidden">
              {editingScript ? (
                <>
                  <div className="p-3.5 border-b border-white/[0.08] flex items-center justify-between bg-black/40">
                    <input
                      type="text"
                      value={editingScript.title}
                      onChange={(e) => {
                        const updated = { ...editingScript, title: e.target.value };
                        scheduleScriptSave(updated);
                      }}
                      className="text-sm font-bold bg-transparent text-white border-0 focus:outline-none w-1/2"
                      placeholder="Script Title..."
                    />

                    <div className="flex items-center space-x-2 text-xs text-white/50">
                      <span className="font-mono text-white/80">
                        {editorMetrics.wordCount} words (~{editorMetrics.estimatedTime})
                      </span>

                      <button
                        onClick={async () => {
                          await onSaveScript(editingScript);
                          await onSelectActiveScript(editingScript.id);
                          window.electronAPI?.showNotch();
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                          activeScriptId === editingScript.id
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-white text-black font-semibold hover:bg-white/90'
                        }`}
                      >
                        {activeScriptId === editingScript.id ? 'Active in Notch' : 'Use in Notch'}
                      </button>

                      <button
                        onClick={() => {
                          if (confirm(`Delete "${editingScript.title}"?`)) {
                            onDeleteScript(editingScript.id);
                            setEditingScript(null);
                          }
                        }}
                        className="p-1.5 text-white/40 hover:text-rose-400 transition"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Cue Marker Toolbar */}
                  <div className="px-4 py-2 border-b border-white/[0.06] bg-black/20 flex items-center space-x-2 overflow-x-auto text-xs">
                    <span className="text-[11px] text-white/40 font-medium">Cues:</span>
                    <button
                      onClick={() => insertCue('LOOK AT CAMERA')}
                      className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px]"
                    >
                      [LOOK AT CAMERA]
                    </button>
                    <button
                      onClick={() => insertCue('PAUSE 2s')}
                      className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px]"
                    >
                      [PAUSE 2s]
                    </button>
                    <button
                      onClick={() => insertCue('SMILE')}
                      className="px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/30 text-[11px]"
                    >
                      [SMILE]
                    </button>
                    <button
                      onClick={() => insertCue('EMPHASIZE')}
                      className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[11px]"
                    >
                      [EMPHASIZE]
                    </button>
                    <button
                      onClick={() => insertCue('SLIDE 2')}
                      className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[11px]"
                    >
                      [SLIDE 2]
                    </button>
                  </div>

                  {/* Editor */}
                  <div className="flex-1 p-4 bg-[#08080a]">
                    <textarea
                      value={editingScript.content}
                      onChange={(e) => {
                        const updated = { ...editingScript, content: e.target.value };
                        scheduleScriptSave(updated);
                      }}
                      onPaste={() => {
                        // Immediately persist & activate after React updates value
                        setTimeout(() => {
                          const active = document.activeElement as HTMLTextAreaElement | null;
                          if (active && active.tagName === 'TEXTAREA') {
                            const updated = { ...editingScript, content: active.value };
                            scheduleScriptSave(updated, true);
                          }
                        }, 0);
                      }}
                      className="w-full h-full bg-transparent text-white/90 text-sm leading-relaxed border-0 focus:outline-none resize-none font-mono"
                      placeholder="Type or paste your spoken script..."
                    />
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center flex-1 text-white/30 space-y-2">
                  <FileText size={28} className="opacity-40" />
                  <p className="text-xs">No script selected.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: AI COACH */}
        {activeTab === 'ai' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto">
            <div className="lg:col-span-6 space-y-5">
              {/* Provider & Key */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-4">
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <Shield size={14} className="text-white/70" />
                  AI Provider & Key Vault
                </h3>

                <div className="grid grid-cols-3 gap-2">
                  {(['gemini', 'openai', 'anthropic'] as AIProvider[]).map((prov) => (
                    <button
                      key={prov}
                      onClick={() =>
                        onUpdateSettings({
                          ai: { ...settings.ai, provider: prov },
                        })
                      }
                      className={`py-2 px-3 rounded-xl text-xs font-semibold capitalize border transition ${
                        settings.ai.provider === prov
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white'
                      }`}
                    >
                      {prov === 'gemini'
                        ? 'Google Gemini'
                        : prov === 'openai'
                        ? 'OpenAI'
                        : 'Anthropic Claude'}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs text-white/60">
                    <span>{settings.ai.provider.toUpperCase()} API Key</span>
                    {hasSavedKey && (
                      <span className="text-emerald-400 font-medium flex items-center gap-1">
                        <Check size={12} /> Key Encrypted in Windows
                      </span>
                    )}
                  </div>
                  <div className="flex space-x-2">
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={hasSavedKey ? '••••••••••••••••••••' : 'Enter API key...'}
                      className="flex-1 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-white/30"
                    />
                    <button
                      onClick={handleSaveApiKey}
                      disabled={isKeySaving || !apiKeyInput.trim()}
                      className="px-4 py-2 rounded-xl bg-white text-black font-semibold text-xs hover:bg-white/90 disabled:opacity-40 transition"
                    >
                      {isKeySaving ? 'Saving...' : 'Save Key'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Ingestion & Generator */}
              <div className="p-5 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                    <Sparkles size={14} className="text-white/70" />
                    Convert Deck / Report to Spoken Script
                  </h3>
                  <button
                    onClick={handleImportFile}
                    className="text-xs text-white/80 hover:underline flex items-center gap-1"
                  >
                    <Upload size={12} /> Import PPTX/DOCX
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Target Duration</label>
                    <select
                      value={settings.ai.targetDurationMinutes}
                      onChange={(e) =>
                        onUpdateSettings({
                          ai: { ...settings.ai, targetDurationMinutes: Number(e.target.value) },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-white focus:outline-none"
                    >
                      <option value={1}>1 Minute (Elevator Pitch)</option>
                      <option value={3}>3 Minutes (Executive Brief)</option>
                      <option value={5}>5 Minutes (Standard Talk)</option>
                      <option value={10}>10 Minutes (Full Presentation)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1">Tone</label>
                    <select
                      value={settings.ai.tone}
                      onChange={(e) =>
                        onUpdateSettings({
                          ai: { ...settings.ai, tone: e.target.value as any },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-white focus:outline-none"
                    >
                      <option value="casual">Natural & Conversational</option>
                      <option value="professional">Executive & Polished</option>
                      <option value="energetic">Energetic & Inspiring</option>
                      <option value="persuasive">Persuasive Pitch</option>
                    </select>
                  </div>
                </div>

                {generateError && (
                  <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs text-rose-300">
                    {generateError}
                  </div>
                )}

                {generateSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-300">
                    {generateSuccess}
                  </div>
                )}

                <button
                  onClick={handleGenerateAIScript}
                  disabled={isGenerating}
                  className="w-full py-2.5 rounded-xl bg-white text-black font-semibold text-xs hover:bg-white/90 disabled:opacity-40 transition flex items-center justify-center space-x-1.5 shadow"
                >
                  <Sparkles size={13} />
                  <span>
                    {isGenerating
                      ? 'Generating Spoken Teleprompter Script...'
                      : `Generate Spoken Script from "${editingScript?.title || 'Selected Script'}"`}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Chat Assistant */}
            <div className="lg:col-span-6 flex flex-col rounded-2xl bg-[#0f0f12] border border-white/[0.08] overflow-hidden h-[540px]">
              <div className="p-3.5 border-b border-white/[0.08] bg-black/40 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Sparkles size={14} className="text-white/80" />
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                    Teleprompter Assistant
                  </h3>
                </div>
                <span className="text-[10px] text-white/40">Shorten • Polish • Add Cues</span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {chatMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      m.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-white text-black font-medium'
                          : 'bg-white/[0.05] text-white/90 border border-white/[0.08]'
                      }`}
                    >
                      {m.content}
                    </div>

                    {m.role === 'assistant' && idx > 0 && (
                      <div className="flex space-x-3 mt-1.5">
                        <button
                          onClick={() => {
                            if (editingScript) {
                              const updated = {
                                ...editingScript,
                                content: `${editingScript.content}\n\n${m.content}`,
                              };
                              setEditingScript(updated);
                              onSaveScript(updated);
                              alert('Inserted into current script.');
                            }
                          }}
                          className="text-[10px] text-white/60 hover:text-white flex items-center gap-1"
                        >
                          <Plus size={10} /> Insert into Script
                        </button>

                        <button
                          onClick={() => {
                            if (editingScript && confirm('Replace entire script with this text?')) {
                              const updated = { ...editingScript, content: m.content };
                              setEditingScript(updated);
                              onSaveScript(updated);
                            }
                          }}
                          className="text-[10px] text-amber-400/80 hover:text-amber-300"
                        >
                          Replace Script
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {isChatLoading && (
                  <div className="text-xs text-white/50 p-2 animate-pulse">
                    Refining script for natural speech...
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-white/[0.08] bg-black/40 flex space-x-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                  placeholder="Ask to shorten, add cues, or punch up tone..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-white focus:outline-none"
                />
                <button
                  onClick={handleSendChat}
                  disabled={isChatLoading || !chatInput.trim()}
                  className="p-2 rounded-xl bg-white text-black font-semibold disabled:opacity-40 transition"
                >
                  <Send size={13} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: SHORTCUTS CHEATSHEET */}
        {activeTab === 'shortcuts' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="p-6 rounded-2xl bg-[#0f0f12] border border-white/[0.08] space-y-5">
              <h3 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                <Keyboard size={14} className="text-white/70" />
                Shortcuts & Keybindings
              </h3>
              <p className="text-xs text-white/50">
                Local shortcuts work when you focus or interact with the Notch window. Global shortcuts work across Windows without hijacking your normal keyboard keys.
              </p>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Play / Pause (Inside Notch)</div>
                    <div className="text-[11px] text-white/40">When Notch is open / focused</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Space
                  </kbd>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Play / Pause (Global)</div>
                    <div className="text-[11px] text-white/40">From any application in background</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Ctrl + Alt + Space
                  </kbd>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Panic / Hide Notch</div>
                    <div className="text-[11px] text-white/40">Instantly dismiss Notch overlay</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Esc
                  </kbd>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Show / Hide Notch</div>
                    <div className="text-[11px] text-white/40">Toggle overlay</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Ctrl + H
                  </kbd>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Open Settings Studio</div>
                    <div className="text-[11px] text-white/40">Opens this configuration studio</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Ctrl + Shift + S
                  </kbd>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Scroll Line Up / Down</div>
                    <div className="text-[11px] text-white/40">Manual line jump</div>
                  </div>
                  <div className="flex space-x-1">
                    <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                      ↑
                    </kbd>
                    <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                      ↓
                    </kbd>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Scroll Speed +/-</div>
                    <div className="text-[11px] text-white/40">Adjust scroll speed globally</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Ctrl + Shift + ↑ / ↓
                  </kbd>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white">Dim Notch Opacity</div>
                    <div className="text-[11px] text-white/40">Increase / decrease transparency</div>
                  </div>
                  <kbd className="px-2 py-0.5 rounded bg-white/[0.1] text-white font-mono text-xs">
                    Alt + = / -
                  </kbd>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
