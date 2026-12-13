// The list of songs heard in Kaleido. Pure, so it's easy to test.
import type { Track } from './innertube/models';

export interface Heard {
  /** When, in milliseconds. */
  at: number;
  track: Track;
}

export const MAX_HEARD = 500;
/** Seconds that count as having listened to a song; half of it when it's shorter. */
export const LISTENED = 30;

export const heardEnough = (seconds: number, duration: number) => seconds >= Math.min(LISTENED, duration ? duration / 2 : LISTENED);

/** Newest first. The same song again right away only moves its time. */
export function addHeard(list: Heard[], track: Track, at: number, max = MAX_HEARD): Heard[] {
  const { setVideoId: _, video: __, plays: ___, ...plain } = track;
  const rest = list[0]?.track.videoId === track.videoId ? list.slice(1) : list;
  return [{ at, track: plain }, ...rest].slice(0, max);
}

const dayOf = (t: number) => new Date(t).setHours(0, 0, 0, 0);

/** "Today", "Yesterday", then the date. */
export function byDay(list: Heard[], now: number): { title: string; items: Heard[] }[] {
  const today = dayOf(now);
  const yesterday = dayOf(today - 12 * 3600_000);
  const days: { day: number; title: string; items: Heard[] }[] = [];
  for (const h of list) {
    const day = dayOf(h.at);
    if (days.at(-1)?.day !== day) {
      const sameYear = new Date(day).getFullYear() === new Date(now).getFullYear();
      const title = day === today ? 'Today' : day === yesterday ? 'Yesterday'
        : new Date(day).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' });
      days.push({ day, title, items: [] });
    }
    days.at(-1)!.items.push(h);
  }
  return days.map(({ title, items }) => ({ title, items }));
}

export function readHeard(json: string | null): Heard[] {
  try {
    const list = JSON.parse(json ?? '[]');
    return Array.isArray(list) ? list.filter((h) => Number.isFinite(h?.at) && typeof h.track?.videoId === 'string' && Array.isArray(h.track.artists)) : [];
  } catch {
    return [];
  }
}
