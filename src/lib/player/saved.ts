// The queue as it's kept between runs. Pure, so it's easy to test.
import type { Track } from '../innertube/models';
import type { Repeat } from './queue';

export interface SavedQueue {
  queue: Track[];
  order: number[];
  pos: number;
  shuffle: boolean;
  repeat: Repeat;
  videoMode: boolean;
  more: { continuation?: string; playlistId?: string };
}

/** Where the music was, kept apart because it changes all the time. */
export interface SavedPlace {
  id: string;
  t: number;
  d: number;
}

/** Enough for days of music, without filling the storage. */
export const MAX_SAVED = 1000;
const BEHIND = 50;

/** Very long queues keep the songs around the current one. */
export function trimQueue(s: SavedQueue, max = MAX_SAVED, behind = BEHIND): SavedQueue {
  if (s.queue.length <= max) return s;
  const from = Math.max(0, Math.min(s.pos - behind, s.order.length - max));
  const order = s.order.slice(from, from + max);
  const kept = [...order].sort((a, b) => a - b);
  const at = new Map(kept.map((old, i) => [old, i]));
  return { ...s, queue: kept.map((i) => s.queue[i]), order: order.map((i) => at.get(i)!), pos: s.pos - from };
}

/** Reads a saved queue back, or null when there's none or it makes no sense. */
export function readQueue(json: string | null): SavedQueue | null {
  try {
    const s = JSON.parse(json ?? 'null');
    if (!Array.isArray(s?.queue) || !s.queue.length || !Array.isArray(s.order)) return null;
    const n = s.queue.length;
    if (!s.queue.every((t: Track) => typeof t?.videoId === 'string' && typeof t.title === 'string' && Array.isArray(t.artists))) return null;
    if (s.order.length !== n || new Set(s.order).size !== n || !s.order.every((i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n)) return null;
    if (!Number.isInteger(s.pos) || s.pos < 0 || s.pos >= n) return null;
    return {
      queue: s.queue,
      order: s.order,
      pos: s.pos,
      shuffle: s.shuffle === true,
      repeat: s.repeat === 'all' || s.repeat === 'one' ? s.repeat : 'off',
      videoMode: s.videoMode === true,
      more: { continuation: s.more?.continuation, playlistId: s.more?.playlistId },
    };
  } catch {
    return null;
  }
}

/** Where to pick `videoId` up again; a song that was about to end starts over. */
export function readPlace(json: string | null, videoId: string): { t: number; d: number } {
  try {
    const p = JSON.parse(json ?? 'null');
    if (p?.id !== videoId || !(p.t > 0)) return { t: 0, d: 0 };
    const d = p.d > 0 ? p.d : 0;
    return { t: d && p.t > d - 5 ? 0 : p.t, d };
  } catch {
    return { t: 0, d: 0 };
  }
}
