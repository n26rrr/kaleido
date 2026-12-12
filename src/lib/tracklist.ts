// Sorting and searching within a playlist. Pure, so it's easy to test.
import type { Track } from './innertube/models';

export type SortKey = 'default' | 'title' | 'artist' | 'album' | 'duration';
export interface ListSort {
  key: SortKey;
  desc: boolean;
}

export const SORTS: { key: SortKey; label: string; asc: string; desc: string }[] = [
  { key: 'default', label: 'Playlist order', asc: 'First to last', desc: 'Last to first' },
  { key: 'title', label: 'Title', asc: 'A to Z', desc: 'Z to A' },
  { key: 'artist', label: 'Artist', asc: 'A to Z', desc: 'Z to A' },
  { key: 'album', label: 'Album', asc: 'A to Z', desc: 'Z to A' },
  { key: 'duration', label: 'Length', asc: 'Shortest first', desc: 'Longest first' },
];

export const NO_SORT: ListSort = { key: 'default', desc: false };

/** Lower case, no accents or punctuation: "Beyoncé – Déjà Vu!" → "beyonce deja vu". */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** Ignore a leading "The" and punctuation, like record shops do. */
const sortName = (s: string | undefined) => (s ?? '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/^the\s+/i, '');

const byText = (get: (t: Track) => string | undefined) => (a: Track, b: Track, dir: number) => {
  const x = sortName(get(a));
  const y = sortName(get(b));
  if (!x || !y) return x ? -1 : y ? 1 : 0; // unknown last, whichever way it's sorted
  return dir * collator.compare(x, y);
};

const COMPARE: Record<Exclude<SortKey, 'default'>, (a: Track, b: Track, dir: number) => number> = {
  title: byText((t) => t.title),
  artist: byText((t) => t.artists[0]?.name),
  album: byText((t) => t.album?.name),
  duration: (a, b, dir) => {
    if (!a.duration || !b.duration) return a.duration ? -1 : b.duration ? 1 : 0;
    return dir * (a.duration - b.duration);
  },
};

/** Tracks matching every word of `query` (title, artists, album), in the chosen order. */
export function arrange(tracks: Track[], query: string, sort: ListSort): Track[] {
  const words = fold(query).split(' ').filter(Boolean);
  let list = words.length
    ? tracks.filter((t) => {
        const hay = fold([t.title, ...t.artists.map((a) => a.name), t.album?.name ?? ''].join(' '));
        return words.every((w) => hay.includes(w));
      })
    : [...tracks];
  if (sort.key === 'default') {
    if (sort.desc) list.reverse();
  } else {
    const cmp = COMPARE[sort.key];
    const dir = sort.desc ? -1 : 1;
    list = list.sort((a, b) => cmp(a, b, dir)); // stable: ties keep playlist order
  }
  return list;
}
