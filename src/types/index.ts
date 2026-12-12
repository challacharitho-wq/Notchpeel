export type PresetSize = 'small' | 'medium' | 'large' | 'custom';
export type MirrorMode = 'none' | 'horizontal' | 'vertical';
export type AIProvider = 'gemini' | 'openai' | 'anthropic';

export interface NotchSettings {
  width: number; // e.g. 520
  height: number; // e.g. 180
  preset: PresetSize;
  cornerRadius: number; // e.g. 24
  opacity: number; // 0.1 to 1.0 (default: 0.95)
  brightness: number; // 0.1 to 1.0 (default: 1.0)
  bgColor: string; // e.g. '#000000'
  fontColor: string; // e.g. '#e2e8f0'
  highlightColor: string; // e.g. '#38bdf8'
  fontFamily: string; // 'Inter', 'Poppins', 'Roboto Mono', 'OpenDyslexic', 'System'
  fontSize: number; // 14 to 40
  fontWeight: string; // 'normal', 'medium', 'semibold', 'bold'
  lineSpacing: number; // 1.2 to 2.5
  letterSpacing: number; // -1 to 5 (px)
  visibleLines: number; // 1 to 10
  mirrorMode: MirrorMode;
  contentProtection: boolean; // hide from screen capture/recording
  clickThrough: boolean; // ignore mouse events
  dockPosition: 'top-center' | 'custom';
  customX?: number;
  customY?: number;
  selectedDisplayId?: number;
}

export interface PrompterSettings {
  scrollSpeed: number; // 1 to 20 px/step
  countdownSeconds: number; // 0 to 5
  voiceFollowEnabled: boolean;
  readingWpm: number; // standard 130 - 160 wpm
  cueMarkersEnabled: boolean;
  autoRestartOnEnd: boolean;
}

export interface AISettings {
  provider: AIProvider;
  model: string;
  targetDurationMinutes: number;
  tone: 'professional' | 'casual' | 'energetic' | 'persuasive' | 'educational';
  audience: string;
  language: string;
  hasApiKey?: boolean; // encrypted via safeStorage
}

export interface ShortcutSettings {
  panic: string; // e.g. 'Escape'
  quit: string; // 'CommandOrControl+Shift+Q'
  showHide: string; // 'CommandOrControl+H'
  playPause: string; // 'Space' or 'CommandOrControl+P'
  scrollDown: string; // 'Down'
  scrollUp: string; // 'Up'
  speedUp: string; // 'CommandOrControl+Shift+Up'
  speedDown: string; // 'CommandOrControl+Shift+Down'
  dimUp: string; // 'Alt+='
  dimDown: string; // 'Alt+-'
  openSettings: string; // 'CommandOrControl+Shift+S'
}

export interface AppSettings {
  notch: NotchSettings;
  prompter: PrompterSettings;
  ai: AISettings;
  shortcuts: ShortcutSettings;
  autoLaunch: boolean;
  theme: 'dark' | 'light';
  activeScriptId?: string;
}

export interface ScriptItem {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  tags?: string[];
  lastPosition?: number;
}

export interface DisplayInfo {
  id: number;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  workArea: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  scaleFactor: number;
  isPrimary: boolean;
  label?: string;
}

export interface FileParseResult {
  title: string;
  content: string;
  slides?: Array<{
    slideNumber: number;
    title?: string;
    body: string;
    notes?: string;
  }>;
}

export interface AIScriptGenerateRequest {
  extractedContent: string;
  targetDurationMinutes: number;
  tone: string;
  audience: string;
  language: string;
  includeSlideMarkers: boolean;
}

export interface AIChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}
