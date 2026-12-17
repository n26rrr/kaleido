// Time-synced lyrics: following along with them, and fetching them from LRCLIB (free,
// open; https://lrclib.net) for songs YouTube has no timed lyrics for (see tracklyrics.ts).

export interface LyricLine {
  /** seconds */
  t: number;
  /** When the singing stops, if known. */
  end?: number;
  text: string;
}

export interface Lyrics {
  synced?: LyricLine[];
  plain?: string;
  source: string;
}

/** Breaks shorter than this (seconds) aren't worth a line of their own. */
const BREAK = 3;

/** In order, with one empty line for each real break, and none before the first words. */
export function tidyLines(all: LyricLine[]): LyricLine[] {
  const sorted = [...all].sort((a, b) => a.t - b.t);
  const lines: LyricLine[] = [];
  sorted.forEach((l, i) => {
    const last = lines.at(-1);
    if (l.text) return void lines.push({ ...l });
    if (!last?.text) return;
    last.end = Math.min(last.end ?? l.t, l.t);
    const next = sorted.slice(i + 1).find((n) => n.text);
    if (next && next.t - l.t >= BREAK) lines.push({ t: l.t, text: '' });
  });
  return lines;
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
  return tidyLines(lines);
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

/** The next line lights up this much (seconds) before its first word. */
const LEAD = 0.12;

/**
 * How long each line takes to sing. Often only its start is known, and spreading a short
 * line over a long wait for the next one leaves the words trailing behind the singer. So
 * a line gets no longer than its length at the song's usual pace, with some room to spare.
 */
export function singingTimes(lines: LyricLine[]): number[] {
  const info = lines.map((l, i) => {
    const next = lines[i + 1];
    const stop = Math.min(l.end ?? Infinity, next?.t ?? Infinity);
    return {
      total: splitLyric(l.text).total,
      gap: (Number.isFinite(stop) ? stop : l.t + 5) - l.t,
      known: l.end !== undefined && (!next || !next.text || l.end < next.t - 0.3),
    };
  });
  const paces = info.filter((x) => x.total >= 6).map((x) => x.gap / x.total).sort((a, b) => a - b);
  const pace = paces[paces.length >> 1] ?? 0.13;
  return info.map(({ total, gap, known }) => Math.max(0.3, known ? gap : Math.min(gap * 0.95, Math.max(0.5, total * pace * 1.5))));
}

/**
 * How far through a break the song is (0–1): the instrumental from line `active` (-1: the
 * intro) to the next words, ending as they light up.
 */
export function breakProgress(lines: LyricLine[], active: number, pos: number): number {
  const from = active < 0 ? 0 : lines[active].t;
  const next = lines.slice(active + 1).find((l) => l.text);
  const to = (next?.t ?? from + 5) - LEAD;
  return to <= from ? 1 : Math.min(1, Math.max(0, (pos - from) / (to - from)));
}

/** The line being sung at `pos` seconds, and how much of it has been (0–1). */
export function singingAt(lines: LyricLine[], times: number[], pos: number): { active: number; progress: number } {
  const active = activeIndex(lines, pos + LEAD);
  if (active < 0) return { active, progress: 0 };
  return { active, progress: Math.min(1, Math.max(0, (pos - lines[active].t) / times[active])) };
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
/** Another length (seconds) means another version, with the words at other times. */
export const SAME_LENGTH = 2;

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
    const l = exact.ok ? toLyrics(await exact.json()) : null;
    if (l?.synced?.length) return l;
    const s = await fetch(`${API}/search?${new URLSearchParams({ track_name: track, artist_name: q.artist })}`);
    if (!s.ok) return l;
    const results: LrclibRecord[] = await s.json();
    const off = (r: LrclibRecord) => (q.duration && r.duration ? Math.abs(r.duration - q.duration) : SAME_LENGTH);
    const nearest = [...results].sort((a, b) => off(a) - off(b));
    const best = nearest.find((r) => r.syncedLyrics && off(r) <= SAME_LENGTH);
    if (best) return toLyrics(best);
    // The words are the same in every version; only the times aren't.
    if (l) return l;
    const words = nearest.find((r) => r.plainLyrics);
    return words ? { plain: words.plainLyrics!, source: 'LRCLIB' } : null;
  } catch {
    return null;
  }
}
