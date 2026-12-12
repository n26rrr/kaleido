// YouTube's general search sometimes puts a different song by the right artist on
// top ("hello oasis" → a live "Roll with It"). Kaleido also runs the songs-only
// search and orders songs by how well they match what was typed.
import type { SearchResults, Track } from './innertube/models';
import { cleanTitle } from './lyrics';
import { fold } from './tracklist';

const words = (s: string) => fold(s).split(' ').filter(Boolean);

/**
 * 0: some typed words are missing. 1: all found. 2: the title is exactly what was typed.
 * 3: title and artist are exactly what was typed ("hello oasis" → Hello by Oasis, while
 * Hello by Grupo Oasis is only a 1).
 */
export function matchScore(query: string, t: Pick<Track, 'title' | 'artists'>): number {
  const q = words(query);
  const artists = t.artists.map((a) => words(a.name));
  const title = words(t.title);
  const all = new Set([...title, ...artists.flat()]);
  if (!q.length || !q.every((w) => all.has(w))) return 0;
  const typed = new Set(q);
  if (![title, words(cleanTitle(t.title))].some((x) => x.length && x.every((w) => typed.has(w)))) return 1;
  const named = new Set([...title, ...artists.filter((a) => a.every((w) => typed.has(w))).flat()]);
  if (!q.every((w) => named.has(w))) return 1;
  return q.every((w) => title.includes(w)) ? 2 : 3;
}

/** "14m plays" → 14000000 */
export function playCount(plays?: string): number {
  const m = plays?.match(/([\d.,]+)\s*(k|m|bn|b)?/i);
  if (!m) return 0;
  const unit = { k: 1e3, m: 1e6, b: 1e9, bn: 1e9 }[(m[2] ?? '').toLowerCase()] ?? 1;
  return Number(m[1].replace(/,/g, '')) * unit;
}

/** Below this, a song that merely has the typed words as its title is likely a copycat. */
const KNOWN = 100_000;

/** Adds the songs-only results and corrects the top result where there's clearly a better one. */
export function rankSearch(query: string, r: SearchResults, songsOnly: Track[]): SearchResults {
  const top = r.top;
  const seen = new Set<string>();
  const songs = [...r.songs, ...songsOnly].filter((t) => !t.isVideo && !seen.has(t.videoId) && seen.add(t.videoId));
  const best = songs
    .map((t) => ({ t, score: matchScore(query, t), plays: playCount(t.plays) }))
    .filter((c) => c.score === 3 || (c.score === 2 && c.plays >= KNOWN))
    .sort((a, b) => b.score - a.score || b.plays - a.plays)[0];

  const isSong = !top || top.kind === 'song' || top.kind === 'video';
  const topScore = top?.track ? matchScore(query, top.track) : 0;
  // The top result itself has no play count, but it's often in the list too.
  const topPlays = playCount(songs.find((t) => t.videoId === top?.track?.videoId)?.plays);
  const better = best && isSong && best.t.videoId !== top?.track?.videoId
    && (best.score > topScore || (best.score === topScore && topPlays > 0 && best.plays > topPlays * 10));

  if (!better) return { ...r, songs: songs.filter((t) => t.videoId !== top?.track?.videoId) };
  const t = best.t;
  const rest = songs.filter((x) => x !== t);
  // What YouTube had on top stays, as the first of the list.
  if (top?.track && !top.track.isVideo && !rest.some((x) => x.videoId === top.track!.videoId)) rest.unshift(top.track);
  return {
    ...r,
    top: { kind: 'song', title: t.title, subtitle: ['Song', t.artists.map((a) => a.name).join(', '), t.album?.name].filter(Boolean).join(' • '), thumb: t.thumb, tracks: [], track: t },
    songs: rest,
  };
}
