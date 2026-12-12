export interface CueMarkerMatch {
  raw: string;
  type: 'pause' | 'camera' | 'slide' | 'smile' | 'emphasize' | 'general';
  text: string;
}

export function parseCueMarker(token: string): CueMarkerMatch | null {
  const match = token.match(/^\[(.*?)\]$/);
  if (!match) return null;
  const inside = match[1].trim();
  const lower = inside.toLowerCase();

  if (lower.startsWith('pause')) {
    return { raw: token, type: 'pause', text: inside };
  }
  if (lower.includes('camera') || lower.includes('look')) {
    return { raw: token, type: 'camera', text: inside };
  }
  if (lower.startsWith('slide')) {
    return { raw: token, type: 'slide', text: inside };
  }
  if (lower.includes('smile')) {
    return { raw: token, type: 'smile', text: inside };
  }
  if (lower.includes('emphasize') || lower.includes('stress')) {
    return { raw: token, type: 'emphasize', text: inside };
  }
  return { raw: token, type: 'general', text: inside };
}

export function calculateScriptMetrics(text: string, wpm: number = 140) {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !w.startsWith('['));
  const wordCount = words.length;
  const charCount = text.length;
  const minutes = wordCount / Math.max(50, wpm);
  const totalSeconds = Math.round(minutes * 60);

  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const estimatedTime = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

  return { wordCount, charCount, totalSeconds, estimatedTime };
}

export function splitIntoLines(text: string): string[] {
  if (!text) return [];
  // Split on newlines, preserving non-empty or line breaks
  const rawLines = text.split('\n');
  const result: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      // blank line spacer
      result.push('');
      continue;
    }
    // If a line is very long, break it into readable chunks of ~12-16 words
    const words = trimmed.split(' ');
    if (words.length > 18) {
      let chunk: string[] = [];
      for (const w of words) {
        chunk.push(w);
        if (chunk.length >= 14 && (w.endsWith('.') || w.endsWith(',') || chunk.length >= 18)) {
          result.push(chunk.join(' '));
          chunk = [];
        }
      }
      if (chunk.length > 0) {
        result.push(chunk.join(' '));
      }
    } else {
      result.push(trimmed);
    }
  }

  return result.filter((l, idx, arr) => !(l === '' && arr[idx - 1] === ''));
}
