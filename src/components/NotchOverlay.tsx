import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  RotateCcw,
  Settings,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  FlipHorizontal,
  Move,
  Anchor,
  X,
  FastForward,
  Rewind,
  MousePointer,
  Mic,
  MicOff,
  Sparkles,
  Sliders,
} from 'lucide-react';
import type { AppSettings, ScriptItem } from '../types';
import { splitIntoLines, parseCueMarker, calculateScriptMetrics } from '../utils/textParser';

interface NotchOverlayProps {
  settings: AppSettings;
  scripts: ScriptItem[];
  activeScriptId: string | null;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onOpenSettings: () => void;
  onPasteScript?: (text: string) => void;
}

export const NotchOverlay: React.FC<NotchOverlayProps> = ({
  settings,
  scripts,
  activeScriptId,
  onUpdateSettings,
  onOpenSettings,
  onPasteScript,
}) => {
  // Modes: 'pill' (compact), 'peek' (hover drop-down), 'prompter' (full teleprompter)
  const [notchState, setNotchState] = useState<'pill' | 'peek' | 'prompter'>('pill');
  const [isPlaying, setIsPlaying] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [scrollOffsetY, setScrollOffsetY] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showControls, setShowControls] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startX: number; startY: number } | null>(null);

  // Active Script
  const activeScript = useMemo(() => {
    return (
      scripts.find((s) => s.id === activeScriptId) ||
      scripts[0] || {
        id: 'default',
        title: 'Demo Script',
        content: 'Welcome to Notch. Docked right under your webcam so you maintain natural eye contact.',
      }
    );
  }, [scripts, activeScriptId]);

  // Lines calculation
  const lines = useMemo(() => {
    return splitIntoLines(activeScript.content || '');
  }, [activeScript.content]);

  // Metrics
  const metrics = useMemo(() => {
    return calculateScriptMetrics(activeScript.content || '', settings.prompter.readingWpm);
  }, [activeScript.content, settings.prompter.readingWpm]);

  // Reset scroll when switching scripts
  useEffect(() => {
    setScrollOffsetY(0);
    setCurrentLineIndex(0);
    setElapsedSeconds(0);
    setIsPlaying(false);
    setCountdown(null);
  }, [activeScript.id]);

  // Sync state to Electron main window bounds
  useEffect(() => {
    window.electronAPI?.setNotchState(notchState);
  }, [notchState]);

  // Global shortcuts handler (modifier-backed shortcuts forwarded from Electron)
  useEffect(() => {
    if (!window.electronAPI?.onShortcut) return;

    const cleanup = window.electronAPI.onShortcut((action: string) => {
      switch (action) {
        case 'playPause':
          togglePlayPause();
          break;
        case 'scrollUp':
          jumpLine(-1);
          break;
        case 'scrollDown':
          jumpLine(1);
          break;
        case 'speedUp':
          adjustSpeed(1);
          break;
        case 'speedDown':
          adjustSpeed(-1);
          break;
        case 'dimUp':
          adjustDim(0.05);
          break;
        case 'dimDown':
          adjustDim(-0.05);
          break;
      }
    });

    return () => {
      cleanup?.();
    };
  }, [isPlaying, currentLineIndex, notchState, settings.notch.opacity, settings.prompter.scrollSpeed]);

  // Local window keyboard events (Space, Arrows, Esc work when interacting with the Notch window)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        jumpLine(1);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        jumpLine(-1);
      } else if (e.code === 'Home') {
        e.preventDefault();
        restartPrompter();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        if (notchState === 'prompter') {
          setNotchState('peek');
        } else if (notchState === 'peek') {
          setNotchState('pill');
        } else {
          window.electronAPI?.hideNotch();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, currentLineIndex, notchState]);

  // Direct Ctrl+V paste into overlay -> immediately becomes active script & persists
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim().length > 0 && onPasteScript) {
        e.preventDefault();
        onPasteScript(text);
        if (notchState === 'pill') {
          setNotchState('peek');
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onPasteScript, notchState]);

  // Timer interval
  useEffect(() => {
    if (isPlaying) {
      timerIntervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [isPlaying]);

  // 60FPS Smooth Auto-scroller
  useEffect(() => {
    if (!isPlaying || countdown !== null) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      return;
    }

    let lastTimestamp = performance.now();
    const lineHeightEst = settings.notch.fontSize * settings.notch.lineSpacing + 8;

    const scrollStep = (now: number) => {
      const delta = (now - lastTimestamp) / 1000;
      lastTimestamp = now;

      const pixelsPerSec = settings.prompter.scrollSpeed * 10 + 15;
      const step = pixelsPerSec * delta;

      setScrollOffsetY((prev) => {
        const next = prev + step;
        const totalContentHeight = lines.length * lineHeightEst;
        const maxScroll = Math.max(300, totalContentHeight + 100);
        if (next >= maxScroll) {
          if (settings.prompter.autoRestartOnEnd) {
            return 0;
          } else {
            setIsPlaying(false);
            return 0;
          }
        }
        return next;
      });

      animFrameRef.current = requestAnimationFrame(scrollStep);
    };

    animFrameRef.current = requestAnimationFrame(scrollStep);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [
    isPlaying,
    countdown,
    lines.length,
    settings.prompter.scrollSpeed,
    settings.notch.fontSize,
    settings.notch.lineSpacing,
    settings.prompter.autoRestartOnEnd,
  ]);

  // Keep currentLineIndex in sync with scrollOffsetY
  useEffect(() => {
    const est = settings.notch.fontSize * settings.notch.lineSpacing + 8;
    const targetLine = Math.max(0, Math.min(lines.length - 1, Math.floor(scrollOffsetY / est)));
    if (targetLine !== currentLineIndex) {
      setCurrentLineIndex(targetLine);
    }
  }, [scrollOffsetY, lines.length, settings.notch.fontSize, settings.notch.lineSpacing]);

  // Voice Following (Web Speech API)
  useEffect(() => {
    if (!settings.prompter.voiceFollowEnabled) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      setIsVoiceListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = settings.ai.language === 'English' ? 'en-US' : 'en-US';

      recognition.onstart = () => setIsVoiceListening(true);
      recognition.onend = () => {
        if (settings.prompter.voiceFollowEnabled && isPlaying) {
          try {
            recognition.start();
          } catch (e) {}
        } else {
          setIsVoiceListening(false);
        }
      };

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript;
        }

        const spokenWords = transcript.toLowerCase().trim().split(/\s+/).slice(-6);
        if (spokenWords.length === 0) return;

        const searchRange = 5;
        const minIdx = Math.max(0, currentLineIndex - 1);
        const maxIdx = Math.min(lines.length - 1, currentLineIndex + searchRange);

        for (let idx = minIdx; idx <= maxIdx; idx++) {
          const lineWords = lines[idx].toLowerCase();
          const matchCount = spokenWords.filter((w) => lineWords.includes(w)).length;
          if (matchCount >= 2 || (spokenWords.length === 1 && lineWords.includes(spokenWords[0]))) {
            jumpToLineIndex(idx);
            break;
          }
        }
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch (err) {
      console.error('Speech recognition error:', err);
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, [settings.prompter.voiceFollowEnabled, isPlaying, currentLineIndex, lines]);

  // Hover mouse pass-through Logic (do not auto-expand pill over browser bar on hover)
  const handleMouseEnter = () => {
    setIsHovered(true);
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    window.electronAPI?.setMouseIgnore(false);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (!dragStartRef.current) {
      window.electronAPI?.setMouseIgnore(true);
    }
  };

  // Actions
  const togglePlayPause = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!isPlaying) {
      if (notchState !== 'prompter') {
        setNotchState('prompter');
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
      setCountdown(null);
    }
  };

  const startCountdown = () => {
    let count = settings.prompter.countdownSeconds;
    setCountdown(count);
    const interval = setInterval(() => {
      count -= 1;
      if (count <= 0) {
        clearInterval(interval);
        setCountdown(null);
        setIsPlaying(true);
      } else {
        setCountdown(count);
      }
    }, 1000);
  };

  const jumpLine = (direction: number) => {
    const nextIdx = Math.max(0, Math.min(lines.length - 1, currentLineIndex + direction));
    jumpToLineIndex(nextIdx);
  };

  const jumpToLineIndex = (targetIdx: number) => {
    const lineHeightEst = settings.notch.fontSize * settings.notch.lineSpacing + 8;
    const targetScroll = targetIdx * lineHeightEst;
    setCurrentLineIndex(targetIdx);
    setScrollOffsetY(targetScroll);
  };

  const restartPrompter = () => {
    setScrollOffsetY(0);
    setCurrentLineIndex(0);
    setElapsedSeconds(0);
    if (isPlaying) {
      setIsPlaying(false);
    }
  };

  const adjustSpeed = (delta: number) => {
    const nextSpeed = Math.max(1, Math.min(20, settings.prompter.scrollSpeed + delta));
    onUpdateSettings({
      prompter: { ...settings.prompter, scrollSpeed: nextSpeed },
    });
  };

  const adjustDim = (delta: number) => {
    const nextOpacity = Math.max(0.1, Math.min(1.0, settings.notch.opacity + delta));
    onUpdateSettings({
      notch: { ...settings.notch, opacity: nextOpacity },
    });
  };

  // Dragging handling
  const didDragRef = useRef(false);
  const handleDragMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    didDragRef.current = false;
    window.electronAPI?.setMouseIgnore(false);
    dragStartRef.current = {
      mouseX: e.screenX,
      mouseY: e.screenY,
      startX: window.screenX,
      startY: window.screenY,
    };

    const handleMouseMove = (moveEvt: MouseEvent) => {
      if (!dragStartRef.current) return;
      const deltaX = moveEvt.screenX - dragStartRef.current.mouseX;
      const deltaY = moveEvt.screenY - dragStartRef.current.mouseY;
      if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
        didDragRef.current = true;
      }
      const newX = dragStartRef.current.startX + deltaX;
      const newY = dragStartRef.current.startY + deltaY;

      window.electronAPI?.setNotchBounds({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      dragStartRef.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Wheel handling for manual scroll
  const handleWheel = (e: React.WheelEvent) => {
    const delta = e.deltaY;
    const est = settings.notch.fontSize * settings.notch.lineSpacing + 8;
    setScrollOffsetY((prev) => {
      const next = Math.max(0, prev + delta * 0.6);
      setCurrentLineIndex(Math.max(0, Math.min(lines.length - 1, Math.floor(next / est))));
      return next;
    });
  };

  // Progress percentage
  const progressPercent = useMemo(() => {
    if (lines.length <= 1) return 0;
    return Math.min(100, Math.round((currentLineIndex / (lines.length - 1)) * 100));
  }, [currentLineIndex, lines.length]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const remainingSeconds = Math.max(0, metrics.totalSeconds - elapsedSeconds);

  const mirrorClass =
    settings.notch.mirrorMode === 'horizontal'
      ? 'scale-x-[-1]'
      : settings.notch.mirrorMode === 'vertical'
      ? 'scale-y-[-1]'
      : '';

  const lineHeightEst = settings.notch.fontSize * settings.notch.lineSpacing + 8;
  const currentLineText = lines[currentLineIndex] || lines[0] || 'Ready to present';
  const bgColor = settings.notch.bgColor || '#000000';

  // ==========================================
  // SIGNATURE CONCAVE NOTCH EAR WINGS
  // ==========================================
  const renderNotchEarWings = () => (
    <>
      {/* Left Concave Wing: blends seamlessly into top screen bezel */}
      <svg
        className="absolute -left-[14px] top-0 w-[14px] h-[14px] pointer-events-none select-none z-50"
        viewBox="0 0 14 14"
        style={{ filter: 'drop-shadow(-1px -1px 0px rgba(255,255,255,0.08))' }}
      >
        <path d="M14 0 H0 C7.732 0 14 6.268 14 14 V0 Z" fill={bgColor} />
      </svg>
      {/* Right Concave Wing */}
      <svg
        className="absolute -right-[14px] top-0 w-[14px] h-[14px] pointer-events-none select-none z-50"
        viewBox="0 0 14 14"
        style={{ filter: 'drop-shadow(1px -1px 0px rgba(255,255,255,0.08))' }}
      >
        <path d="M0 0 H14 C6.268 0 0 6.268 0 14 V0 Z" fill={bgColor} />
      </svg>
    </>
  );

  // ==========================================
  // 1. COMPACT PILL MODE (Dynamic Island Capsule)
  // ==========================================
  if (notchState === 'pill') {
    return (
      <div className="w-full h-full flex items-start justify-center pt-0 overflow-visible">
        <motion.div
          initial={{ y: -20, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 400 }}
          className="relative flex items-center justify-between px-3 h-[36px] rounded-b-[18px] text-white shadow-2xl cursor-grab active:cursor-grabbing group select-none"
          style={{
            width: 260,
            backgroundColor: bgColor,
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
            borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
            borderRight: '1px solid rgba(255, 255, 255, 0.08)',
            opacity: settings.notch.opacity,
            filter: `brightness(${settings.notch.brightness})`,
          }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onMouseDown={handleDragMouseDown}
          onClick={() => {
            if (!didDragRef.current) setNotchState('peek');
          }}
        >
          {renderNotchEarWings()}

          {/* Left: Camera Aperture & LED Status */}
          <div className="flex items-center space-x-2">
            <div className="relative w-3.5 h-3.5 rounded-full bg-[#050507] border border-white/20 flex items-center justify-center">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPlaying
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse'
                    : isVoiceListening
                    ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                    : 'bg-white/40'
                }`}
              />
            </div>
            <span className="text-[11px] font-medium tracking-tight text-white/90 truncate max-w-[90px]">
              {activeScript.title}
            </span>
          </div>

          {/* Right: Direct Play/Pause, Settings & Metrics */}
          <div className="flex items-center space-x-1.5 text-xs">
            <button
              onClick={togglePlayPause}
              className={`p-1.5 rounded-full transition shadow ${
                isPlaying
                  ? 'bg-amber-400 text-black hover:bg-amber-300'
                  : 'bg-white text-black hover:bg-white/90'
              }`}
              title={isPlaying ? 'Pause' : 'Play Prompter'}
            >
              {isPlaying ? <Pause size={10} /> : <Play size={10} />}
            </button>

            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenSettings();
              }}
              className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition"
              title="Open Settings Studio"
            >
              <Settings size={12} />
            </button>

            <ChevronDown size={12} className="text-white/40 group-hover:text-white transition" />
          </div>
        </motion.div>
      </div>
    );
  }

  // ==========================================
  // 2. HOVER "PEEK" MODE (Drop-Down Notch Peek)
  // ==========================================
  if (notchState === 'peek') {
    return (
      <div className="w-full h-full flex items-start justify-center pt-0 overflow-visible">
        <motion.div
          initial={{ y: -15, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ type: 'spring', damping: 26, stiffness: 380 }}
          className="relative flex flex-col justify-between px-3.5 py-2 h-[82px] rounded-b-[24px] text-white shadow-2xl select-none"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onMouseDown={handleDragMouseDown}
          style={{
            width: 390,
            backgroundColor: bgColor,
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
            borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
            borderRight: '1px solid rgba(255, 255, 255, 0.08)',
            opacity: settings.notch.opacity,
            filter: `brightness(${settings.notch.brightness})`,
          }}
        >
          {renderNotchEarWings()}

          {/* Top Row: Camera + Title + WPM + Close */}
          <div className="flex items-center justify-between text-xs text-white/80">
            <div className="flex items-center space-x-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
              <span className="font-semibold text-white tracking-tight truncate max-w-[170px]">
                {activeScript.title}
              </span>
            </div>

            <div className="flex items-center space-x-2 text-[10px] text-white/60 font-mono">
              <span>{settings.prompter.readingWpm} WPM</span>
              <span>•</span>
              <span>{formatTime(remainingSeconds)} left</span>

              <button
                onClick={() => setNotchState('pill')}
                className="p-0.5 rounded text-white/50 hover:text-white transition"
                title="Collapse to Pill"
              >
                <ChevronUp size={13} />
              </button>
            </div>
          </div>

          {/* Middle Row: Line Peek Spotlight Preview */}
          <div
            onClick={() => setNotchState('prompter')}
            className="px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs font-medium text-white/90 truncate cursor-pointer hover:bg-white/[0.07] transition"
          >
            <span className="text-white/40 mr-1.5 font-mono text-[10px]">CURRENT:</span>
            <span>{currentLineText}</span>
          </div>

          {/* Bottom Row: Quick Action Micro-Pills */}
          <div className="flex items-center justify-between pt-0.5 text-xs">
            <div className="flex items-center space-x-1.5">
              {/* Play / Pause button */}
              <button
                onClick={togglePlayPause}
                className="flex items-center space-x-1 px-2.5 py-1 rounded-full bg-white text-black font-semibold text-[11px] hover:bg-white/90 shadow-md transition"
              >
                {isPlaying ? <Pause size={11} /> : <Play size={11} />}
                <span>{isPlaying ? 'Pause' : 'Start'}</span>
              </button>

              {/* Speed - / + */}
              <div className="flex items-center rounded-full bg-white/[0.08] border border-white/[0.08] px-2 py-0.5 text-[10px] font-mono text-white/80 space-x-1.5">
                <button
                  onClick={() => adjustSpeed(-1)}
                  className="hover:text-white transition"
                  title="Slower"
                >
                  -
                </button>
                <span>{settings.prompter.scrollSpeed}x</span>
                <button
                  onClick={() => adjustSpeed(1)}
                  className="hover:text-white transition"
                  title="Faster"
                >
                  +
                </button>
              </div>

              {/* Voice follow toggle */}
              <button
                onClick={() =>
                  onUpdateSettings({
                    prompter: {
                      ...settings.prompter,
                      voiceFollowEnabled: !settings.prompter.voiceFollowEnabled,
                    },
                  })
                }
                className={`p-1 rounded-full transition ${
                  settings.prompter.voiceFollowEnabled
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-white/40 hover:text-white'
                }`}
                title={
                  settings.prompter.voiceFollowEnabled
                    ? 'Voice Follow Active'
                    : 'Enable Voice Follow'
                }
              >
                <Mic size={12} />
              </button>
            </div>

            <div className="flex items-center space-x-1">
              {/* Expand to Full Prompter */}
              <button
                onClick={() => setNotchState('prompter')}
                className="flex items-center space-x-1 px-2 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-white/80 hover:text-white text-[10px] transition"
                title="Expand Prompter"
              >
                <Maximize2 size={10} />
                <span>Prompter</span>
              </button>

              {/* Settings */}
              <button
                onClick={onOpenSettings}
                className="p-1 rounded-full text-white/40 hover:text-white transition"
                title="Open Settings"
              >
                <Settings size={12} />
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // ==========================================
  // 3. FULL PROMPTER MODE (Full Teleprompter Display)
  // ==========================================
  return (
    <div
      ref={containerRef}
      className={`w-full h-full flex flex-col items-center justify-start overflow-visible ${mirrorClass}`}
    >
      <motion.div
        layout
        initial={{ y: -10, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', damping: 28, stiffness: 340 }}
        onMouseEnter={() => {
          setShowControls(true);
          handleMouseEnter();
        }}
        onMouseLeave={() => {
          setShowControls(false);
          handleMouseLeave();
        }}
        className="relative flex flex-col h-full select-none shadow-2xl backdrop-blur-3xl overflow-hidden"
        style={{
          width: settings.notch.width,
          backgroundColor: bgColor,
          borderBottomLeftRadius: `${settings.notch.cornerRadius || 24}px`,
          borderBottomRightRadius: `${settings.notch.cornerRadius || 24}px`,
          opacity: settings.notch.opacity,
          filter: `brightness(${settings.notch.brightness})`,
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
          borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        {renderNotchEarWings()}

        {/* Top Hardware Bezel Bar */}
        <div className="relative flex items-center justify-between px-3.5 py-1.5 border-b border-white/[0.08] bg-black/50 text-xs text-white/70 z-20">
          {/* Left: Drag Handle, Snap & Title */}
          <div className="flex items-center space-x-1.5">
            <div
              onMouseDown={handleDragMouseDown}
              className="cursor-move p-1 text-white/40 hover:text-white rounded hover:bg-white/10 transition"
              title="Drag Notch"
            >
              <Move size={12} />
            </div>

            <button
              onClick={() => window.electronAPI?.snapNotchToCenter()}
              className="p-1 text-white/40 hover:text-white rounded hover:bg-white/10 transition"
              title="Snap to Top-Center"
            >
              <Anchor size={12} />
            </button>

            {/* Webcam aperture indicator */}
            <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />

            <span className="font-semibold text-white/90 truncate max-w-[150px] pl-1 tracking-tight text-[11px]">
              {activeScript.title}
            </span>
          </div>

          {/* Center: Live Timer & Progress */}
          <div className="flex items-center space-x-2.5 font-mono text-[11px] text-white/50">
            <span className="text-white/80 font-medium">{formatTime(elapsedSeconds)}</span>
            <span>/</span>
            <span>-{formatTime(remainingSeconds)}</span>
            <span className="text-white/30">•</span>
            <span className="text-white/90 font-semibold">{progressPercent}%</span>
          </div>

          {/* Right: Quick HUD buttons */}
          <div className="flex items-center space-x-1">
            {/* Voice Follow toggle */}
            <button
              onClick={() =>
                onUpdateSettings({
                  prompter: {
                    ...settings.prompter,
                    voiceFollowEnabled: !settings.prompter.voiceFollowEnabled,
                  },
                })
              }
              className={`p-1 rounded transition ${
                settings.prompter.voiceFollowEnabled
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-white/40 hover:text-white'
              }`}
              title="Voice Following"
            >
              <Mic size={12} />
            </button>

            {/* Mirror mode toggle */}
            <button
              onClick={() => {
                const modes: Array<'none' | 'horizontal' | 'vertical'> = ['none', 'horizontal', 'vertical'];
                const nextMode = modes[(modes.indexOf(settings.notch.mirrorMode) + 1) % modes.length];
                onUpdateSettings({ notch: { ...settings.notch, mirrorMode: nextMode } });
              }}
              className={`p-1 rounded transition ${
                settings.notch.mirrorMode !== 'none'
                  ? 'bg-white/20 text-white'
                  : 'text-white/40 hover:text-white'
              }`}
              title={`Mirror: ${settings.notch.mirrorMode}`}
            >
              <FlipHorizontal size={12} />
            </button>

            {/* Minimize to Peek */}
            <button
              onClick={() => setNotchState('peek')}
              className="p-1 text-white/40 hover:text-white rounded hover:bg-white/10 transition"
              title="Collapse to Peek"
            >
              <Minimize2 size={12} />
            </button>

            {/* Play / Pause button in Top Bar */}
            <button
              onClick={togglePlayPause}
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center space-x-1 transition ${
                isPlaying ? 'bg-amber-400 text-black' : 'bg-white text-black hover:bg-white/90'
              }`}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause size={10} /> : <Play size={10} />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            {/* Settings */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenSettings();
              }}
              className="p-1 text-white/50 hover:text-white rounded hover:bg-white/10 transition"
              title="Settings Studio"
            >
              <Settings size={12} />
            </button>

            {/* Hide Notch */}
            <button
              onClick={() => window.electronAPI?.hideNotch()}
              className="p-1 text-white/40 hover:text-rose-400 rounded hover:bg-white/10 transition"
              title="Hide Notch"
            >
              <X size={12} />
            </button>
          </div>
        </div>

        {/* Fine Progress Line */}
        <div className="w-full h-[1.5px] bg-white/[0.06] relative z-20">
          <div
            className="h-full bg-white transition-all duration-150"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* 3-2-1 Countdown Overlay */}
        <AnimatePresence>
          {countdown !== null && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.2 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center z-40"
            >
              <motion.div
                key={countdown}
                initial={{ scale: 1.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="text-5xl font-black text-white font-mono tracking-tight"
              >
                {countdown}
              </motion.div>
              <p className="text-[11px] text-white/50 mt-1 font-medium tracking-wider uppercase">
                Look straight at webcam
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Teleprompter Scrolling Area */}
        <div
          ref={scrollAreaRef}
          onWheel={handleWheel}
          className="relative flex-1 w-full overflow-hidden px-8 py-2 no-scrollbar"
        >
          {/* Apple Spotlight Focus Beam */}
          <div
            className="absolute left-0 right-0 pointer-events-none z-10 transition-all duration-200"
            style={{
              top: '40%',
              transform: 'translateY(-50%)',
              height: `${lineHeightEst * 1.25}px`,
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.02) 0%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.02) 100%)',
              borderTop: '1px solid rgba(255, 255, 255, 0.14)',
              borderBottom: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          />

          {/* Scrolling Lines Container */}
          <div
            className="w-full transition-transform ease-linear will-change-transform"
            style={{
              transform: `translateY(${-scrollOffsetY + 36}px)`,
              fontFamily: settings.notch.fontFamily || 'Inter',
              letterSpacing: `${settings.notch.letterSpacing}px`,
            }}
          >
            {lines.map((line, idx) => {
              const distance = idx - currentLineIndex;
              const isCurrent = distance === 0;
              const isPast = distance < 0;
              const isCue = line.startsWith('[') && line.endsWith(']');
              const cueMatch = isCue ? parseCueMarker(line) : null;

              let lineOpacity = 0.5;
              if (isCurrent) lineOpacity = 1.0;
              else if (isPast) lineOpacity = Math.max(0.18, 0.38 - Math.abs(distance) * 0.1);
              else lineOpacity = Math.max(0.24, 0.65 - distance * 0.1);

              return (
                <div
                  key={idx}
                  onClick={() => jumpToLineIndex(idx)}
                  className={`cursor-pointer transition-all duration-200 py-1 text-center ${
                    isCurrent ? 'font-semibold' : 'font-normal'
                  }`}
                  style={{
                    fontSize: `${isCurrent ? settings.notch.fontSize + 2 : settings.notch.fontSize}px`,
                    lineHeight: settings.notch.lineSpacing,
                    opacity: lineOpacity,
                    color: isCurrent
                      ? settings.notch.highlightColor || '#ffffff'
                      : settings.notch.fontColor || '#e5e5ea',
                    transform: isCurrent ? 'scale(1.02)' : 'scale(1.0)',
                  }}
                >
                  {cueMatch ? (
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase border ${
                        cueMatch.type === 'camera'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : cueMatch.type === 'pause'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : cueMatch.type === 'slide'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                          : cueMatch.type === 'smile'
                          ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                          : 'bg-violet-500/20 text-violet-300 border-violet-500/40'
                      }`}
                    >
                      {cueMatch.text}
                    </span>
                  ) : line === '' ? (
                    <div className="h-4" />
                  ) : (
                    line
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Floating Minimalist Control Capsule (Pops up on hover or paused) */}
        <AnimatePresence>
          {(showControls || !isPlaying) && (
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center space-x-2 px-3 py-1.5 rounded-full bg-black/85 backdrop-blur-2xl border border-white/20 shadow-2xl z-30"
            >
              {/* Restart */}
              <button
                onClick={restartPrompter}
                className="p-1.5 text-white/60 hover:text-white rounded-full hover:bg-white/10 transition"
                title="Restart (Home)"
              >
                <RotateCcw size={13} />
              </button>

              {/* Back 1 line */}
              <button
                onClick={() => jumpLine(-1)}
                className="p-1.5 text-white/60 hover:text-white rounded-full hover:bg-white/10 transition"
                title="Back 1 line (Up Arrow)"
              >
                <Rewind size={13} />
              </button>

              {/* Play / Pause button */}
              <button
                onClick={togglePlayPause}
                className="px-3 py-1 rounded-full bg-white text-black font-bold text-xs flex items-center space-x-1 hover:bg-white/90 shadow transition"
                title="Play / Pause (Space)"
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              {/* Forward 1 line */}
              <button
                onClick={() => jumpLine(1)}
                className="p-1.5 text-white/60 hover:text-white rounded-full hover:bg-white/10 transition"
                title="Forward 1 line (Down Arrow)"
              >
                <FastForward size={13} />
              </button>

              <div className="w-[1px] h-3.5 bg-white/20 my-auto" />

              {/* Speed controls */}
              <div className="flex items-center space-x-1 text-[11px] font-mono text-white/80">
                <button
                  onClick={() => adjustSpeed(-1)}
                  className="px-1.5 py-0.5 rounded hover:bg-white/10 text-white/50 hover:text-white"
                  title="Slower"
                >
                  -
                </button>
                <span className="font-semibold text-white">{settings.prompter.scrollSpeed}x</span>
                <button
                  onClick={() => adjustSpeed(1)}
                  className="px-1.5 py-0.5 rounded hover:bg-white/10 text-white/50 hover:text-white"
                  title="Faster"
                >
                  +
                </button>
              </div>

              {/* Click-through toggle */}
              <button
                onClick={() =>
                  onUpdateSettings({
                    notch: { ...settings.notch, clickThrough: !settings.notch.clickThrough },
                  })
                }
                className={`p-1.5 rounded-full transition ${
                  settings.notch.clickThrough
                    ? 'text-white bg-white/20'
                    : 'text-white/40 hover:text-white hover:bg-white/10'
                }`}
                title="Click-Through Mode"
              >
                <MousePointer size={12} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
