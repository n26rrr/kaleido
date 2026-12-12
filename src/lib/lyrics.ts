// Time-synced lyrics from LRCLIB (free, open; https://lrclib.net), with the
// LRC parser and active-line lookup used by the Now Playing view.

export interface LyricLine {
  /** seconds */
  t: number;
  text: string;
}

export interface Lyrics {
  synced?: LyricLine[];
  plain?: string;
  source: string;
}

const TAG = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;

export function parseLrc(lrc: string): LyricLine[] {
  let offset = 0;
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i);
    if (off) { offset = Number(off[1]) / 1000; continue; }
    const stamps = [...raw.matchAll(TAG)];
    if (!stamps.length) continue;
    const text = raw.replace(TAG, '').trim();
    for (const m of stamps) {
      const t = Number(m[1]) * 60 + Number(m[2].replace(':', '.'));
      lines.push({ t: Math.max(0, t - offset), text });
    }
  }
  lines.sort((a, b) => a.t - b.t);
  // Collapse runs of empty lines (instrumental breaks) into one marker.
  return lines.filter((l, i) => l.text || (i > 0 && lines[i - 1].text));
}

/** Index of the line being sung at time t (-1 before the first line). */
export function activeIndex(lines: LyricLine[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

export interface LyricWord {
  text: string;
  /** Character offsets in singing order (brackets and spaces not counted). */
  start: number;
  end: number;
}

export interface LyricParts {
  /** The main vocal. */
  main: LyricWord[];
  /** Bracketed parts, e.g. backing vocals "(oh, oh)": shown smaller on their own line. */
  bg: LyricWord[];
  total: number;
}

const PUNCT_ONLY = /^[\p{P}\p{S}]+$/u;

/**
 * Splits a lyric line into main words and bracketed (backing vocal) words.
 * Offsets follow the original order, so a karaoke fill can sweep word by word
 * through both, and wraps naturally when a line spans several screen lines.
 */
export function splitLyric(text: string): LyricParts {
  const main: LyricWord[] = [];
  const bg: LyricWord[] = [];
  let last: LyricWord | null = null;
  let depth = 0;
  let cur = '';
  let curBg = false;
  let n = 0;
  const flush = () => {
    if (!cur) return;
    if (last && PUNCT_ONLY.test(cur)) {
      // Stray punctuation such as the "," in "(yeah)," sticks to the previous word.
      last.text += cur;
      last.end += cur.length;
      n += cur.length;
    } else {
      last = { text: cur, start: n, end: n + cur.length };
      n += cur.length;
      (curBg ? bg : main).push(last);
    }
    cur = '';
  };
  for (const ch of text) {
    if (ch === '(' || ch === '[') { flush(); depth++; continue; }
    if (ch === ')' || ch === ']') { flush(); depth = Math.max(0, depth - 1); continue; }
    if (/\s/.test(ch)) { flush(); continue; }
    if (!cur) curBg = depth > 0;
    cur += ch;
  }
  flush();
  return { main, bg, total: n };
}

/** How much of a word is lit (0–1) when `progress` (0–1) of the line has been sung. */
export function wordFill(w: LyricWord, progress: number, total: number): number {
  if (!total || w.end <= w.start) return progress >= 1 ? 1 : 0;
  const pos = progress * total;
  return Math.min(1, Math.max(0, (pos - w.start) / (w.end - w.start)));
}

/** Strip "(2004 Remaster)", "(feat. X)", "- Live" etc. so lookups match. */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([](?:feat\.?|ft\.?|with)\s[^)\]]*[)\]]/gi, '')
    .replace(/\s*[([][^)\]]*(?:remaster|remix|version|edit|live|mono|stereo|deluxe|bonus|official)[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(?:\d{4}\s+)?(?:remaster(?:ed)?|live|single version|radio edit).*$/i, '')
    .trim();
}

interface LrclibRecord {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  duration?: number;
  instrumental?: boolean;
}

const API = 'https://lrclib.net/api';

export async function fetchLyrics(q: { title: string; artist: string; album?: string; duration?: number }): Promise<Lyrics | null> {
  const track = cleanTitle(q.title);
  const toLyrics = (r: LrclibRecord): Lyrics | null => {
    if (r.syncedLyrics) return { synced: parseLrc(r.syncedLyrics), plain: r.plainLyrics ?? undefined, source: 'LRCLIB' };
    if (r.plainLyrics) return { plain: r.plainLyrics, source: 'LRCLIB' };
    return null;
  };
  try {
    const p = new URLSearchParams({ track_name: track, artist_name: q.artist });
    if (q.album) p.set('album_name', q.album);
    if (q.duration) p.set('duration', String(Math.round(q.duration)));
    const exact = await fetch(`${API}/get?${p}`);
    if (exact.ok) {
      const l = toLyrics(await exact.json());
      if (l) return l;
    }
    const s = await fetch(`${API}/search?${new URLSearchParams({ track_name: track, artist_name: q.artist })}`);
    if (!s.ok) return null;
    const results: LrclibRecord[] = await s.json();
    const close = (r: LrclibRecord) => !q.duration || !r.duration || Math.abs(r.duration - q.duration) <= 4;
    const best = results.find((r) => r.syncedLyrics && close(r)) ?? results.find((r) => r.plainLyrics && close(r));
    return best ? toLyrics(best) : null;
  } catch {
    return null;
  }
}
