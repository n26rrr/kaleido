// The official song goes on top. YouTube's general search often puts something else there: a
// music video, a fan's upload, a cover, or another song by the right artist ("hello oasis" → a
// live "Roll with It"). Kaleido also runs the songs-only search, which only has what labels and
// artists deliver, and picks the song that best fits what was typed.
import type { Card, SearchResults, Track } from './innertube/models';
import { cleanTitle } from './lyrics';
import { fold } from './tracklist';

type Named = Pick<Track, 'title' | 'artists'>;

const words = (s: string) => fold(s).split(' ').filter(Boolean);

const BRACKETS = /\s*[([][^)\]]*[)\]]/g;
const SUFFIX = /\s+[-–]\s+.*$/;
/** "Running Up That Hill (A Deal With God)" → "Running Up That Hill" */
const bare = (title: string) => title.replace(BRACKETS, '').replace(SUFFIX, '').trim();

/**
 * 0: some typed words are missing. 1: all found. 1.5: the title, and part of the artist's name
 * ("hello oasis" → Hello by Grupo Oasis). 2: the title is exactly what was typed. 3: title and
 * artist are exactly what was typed ("hello oasis" → Hello by Oasis).
 */
export function matchScore(query: string, t: Named): number {
  const q = words(query);
  const artists = t.artists.map((a) => words(a.name));
  const title = words(t.title);
  const all = new Set([...title, ...artists.flat()]);
  if (!q.length || !q.every((w) => all.has(w))) return 0;
  const typed = new Set(q);
  if (![title, words(cleanTitle(t.title)), words(bare(t.title))].some((x) => x.length && x.every((w) => typed.has(w)))) return 1;
  const named = new Set([...title, ...artists.filter((a) => a.every((w) => typed.has(w))).flat()]);
  if (!q.every((w) => named.has(w))) return 1.5;
  return q.every((w) => title.includes(w)) ? 2 : 3;
}

/** "14m plays" → 14000000 */
export function playCount(plays?: string): number {
  const m = plays?.match(/([\d.,]+)\s*(k|m|bn|b)?/i);
  if (!m) return 0;
  const unit = { k: 1e3, m: 1e6, b: 1e9, bn: 1e9 }[(m[2] ?? '').toLowerCase()] ?? 1;
  return Number(m[1].replace(/,/g, '')) * unit;
}

const OTHER_TAKES = /\b(karaoke|covers?|tribute|instrumental|slowed|slowtempo|sped|speed|nightcore|reverb|8d|remix|mix|live|extended|workout|acoustic|demo|a ?cappella|lullaby|piano|choir|orchestral|metal|house|hardstyle|like a version|made famous|in the style of|originally performed)\b/g;
const COPYISTS = /\b(karaoke|tribute|nightcore|workout|lullaby|covers?)\b/;

/** The kinds of take that were typed: "creep live" → live. */
const askedTakes = (query: string): string[] => fold(query).match(OTHER_TAKES) ?? [];

/** Another take on a song: a cover, karaoke, sped up, live… unless that's what was typed. */
export function otherTake(query: string, t: Named): boolean {
  const typed = fold(query);
  // Only what stands beside the title counts: "Live Forever" and "Piano Man" are songs.
  const extras = fold([...(t.title.match(BRACKETS) ?? []), t.title.replace(BRACKETS, '').match(SUFFIX)?.[0] ?? ''].join(' '));
  if ((extras.match(OTHER_TAKES) ?? []).some((w) => !` ${typed} `.includes(` ${w} `))) return true;
  const by = fold(t.artists.map((a) => a.name).join(' '));
  return COPYISTS.test(by) && !COPYISTS.test(typed);
}

/** `song` is what's heard in `video`: its title and main artist are both named there. */
export function isSongOf(song: Named, video: Named): boolean {
  const there = new Set([...words(video.title), ...video.artists.flatMap((a) => words(a.name))]);
  const title = words(bare(song.title) || song.title);
  const artist = words(song.artists[0]?.name ?? '');
  return title.length > 0 && artist.length > 0 && words(video.title).length > 0
    && title.every((w) => words(video.title).includes(w)) && artist.every((w) => there.has(w));
}

/** Below this, a song that merely has the typed words as its title is likely a copycat. */
const KNOWN = 100_000;
/** A hit, which beats an album of the same name. */
const HIT = 50_000_000;
/** From here on, it's surely the song everyone means. */
const FAMOUS = 1_000_000_000;

const wantsVideo = (query: string) => /\b(video|videoclip|clip|mv|visuali[sz]er)\b/.test(fold(query));
const sameSong = (a: Named, b: Named) => fold(a.title) === fold(b.title) && fold(a.artists[0]?.name ?? '') === fold(b.artists[0]?.name ?? '');

interface Candidate { t: Track; score: number; plays: number; other: boolean }

function bestSong(query: string, songs: Track[], top?: SearchResults['top']): Candidate | undefined {
  const video = top?.track?.isVideo ? top.track : undefined;
  const asked = askedTakes(query);
  const asAsked = (t: Track) => asked.every((w) => ` ${fold(t.title)} `.includes(` ${w} `));
  return songs
    .map((t): Candidate => ({ t, score: matchScore(query, t), plays: playCount(t.plays), other: otherTake(query, t) }))
    // Typed a little differently, but it's the song in the video YouTube found.
    .map((c) => (c.score < 2 && video && !c.other && asAsked(c.t) && isSongOf(c.t, video) ? { ...c, score: 2, plays: Math.max(c.plays, KNOWN) } : c))
    .filter((c) => c.score === 3 || (c.score === 2 && c.plays >= KNOWN) || (c.score === 1.5 && c.plays >= KNOWN * 10))
    .sort((a, b) => Number(a.other) - Number(b.other) || b.score - a.score || b.plays - a.plays)[0];
}

const settled = (best?: Candidate) => !!best && !best.other && (best.score === 3 || best.plays >= FAMOUS);
const isPage = (r: SearchResults) => r.top?.kind === 'artist' || r.top?.kind === 'album' || r.top?.kind === 'playlist';
const allSongs = (r: SearchResults, songsOnly: Track[]) => [...r.songs, ...songsOnly, ...(r.top?.track ? [r.top.track] : [])].filter((t) => !t.isVideo);

/**
 * Songs to look for by name when the song everyone means isn't among the results yet. The
 * videos tell which one that is: "hello" finds no song by Adele, but does find "Adele - Hello".
 */
export function songHints(query: string, r: SearchResults, songsOnly: Track[]): string[] {
  if (wantsVideo(query) || isPage(r) || settled(bestSong(query, allSongs(r, songsOnly), r.top))) return [];
  const typed = words(query);
  const videos = [r.top?.track, ...r.videos].filter((t): t is Track => !!t?.isVideo && !otherTake(query, t));
  const names = videos
    .filter((v) => titled(v) || v === r.top?.track)
    .map((v) => [v.official ? `${v.artists[0]?.name ?? ''} ${bare(v.title) || v.title}` : v.title.replace(BRACKETS, ''), ...askedTakes(query)].join(' ').trim())
    .filter((n) => n && fold(n) !== fold(query));
  return [...new Map(names.map((n) => [fold(n), n])).values()].slice(0, 3);

  function titled(v: Track) {
    const there = words(v.title);
    // Podcasts have no views here, and a fan's upload is named "Artist - Title".
    return typed.every((w) => there.includes(w)) && !!v.plays && (v.official || /\s*[-–]\s/.test(v.title));
  }
}

/**
 * The artist to ask for the song when no search gives it. YouTube's leaves some of the biggest
 * songs out entirely: "Shape of You" only finds covers, and videos that say it's Ed Sheeran's.
 */
export function artistToAsk(query: string, r: SearchResults, songsOnly: Track[]): Card | undefined {
  if (wantsVideo(query) || isPage(r)) return undefined;
  const songs = allSongs(r, songsOnly);
  if (settled(bestSong(query, songs, r.top))) return undefined;
  const typed = words(query);
  const named = (a: string[], where: string[]) => a.length > 0 && a.every((w) => where.includes(w));
  const videos = [r.top?.track, ...r.videos].filter((t): t is Track => !!t?.isVideo)
    .map((v) => [...words(v.title), ...v.artists.flatMap((a) => words(a.name))])
    .filter((there) => typed.every((w) => there.includes(w)));
  return r.artists.find((a) => {
    const name = words(a.title);
    if (!a.browseId || playCount(a.subtitle) < KNOWN * 10 || typed.every((w) => name.includes(w))) return false;
    if (!named(name, typed) && !videos.some((there) => named(name, there))) return false;
    return !songs.some((t) => t.artists.some((x) => fold(x.name) === fold(a.title)) && matchScore(query, t) >= 2 && !otherTake(query, t));
  });
}

/** The songs of an artist's list that are what was typed. */
export const fitting = (query: string, songs: Track[]) => songs.filter((t) => !t.isVideo && matchScore(query, t) >= 2 && !otherTake(query, t));

/** The artist, album or playlist on top is what was typed, so it stays. */
function fits(query: string, top: NonNullable<SearchResults['top']>, best: Candidate): boolean {
  const name = (s: string) => fold(s).replace(/^the /, '');
  if (top.kind === 'playlist' || top.kind === 'other') return false;
  if (name(top.title) !== name(query)) return false;
  if (best.plays < HIT) return true;
  // An album gives way to its own title song only.
  if (top.kind !== 'artist') return !best.t.artists.some((a) => ` ${fold(top.subtitle)} `.includes(` ${fold(a.name)} `));
  // An artist who happens to have the name of a far bigger hit.
  const audience = playCount(top.subtitle);
  return !audience || best.plays < audience * 50;
}

/** An artist named exactly what was typed, when YouTube has nothing on top ("heart"). */
function namesake(query: string, r: SearchResults, songs: Track[]): SearchResults['top'] {
  const a = r.artists.find((x) => fold(x.title) === fold(query) && playCount(x.subtitle) >= KNOWN * 10);
  return a && { ...a, tracks: songs.filter((t) => t.artists.some((x) => fold(x.name) === fold(a.title))) };
}

/** Adds the songs-only results, puts the official song on top, and sorts copies to the end. */
export function rankSearch(query: string, found: SearchResults, songsOnly: Track[]): SearchResults {
  const seen = new Set<string>();
  const songs = [...found.songs, ...songsOnly].filter((t) => !t.isVideo && !seen.has(t.videoId) && seen.add(t.videoId));
  const r: SearchResults = { ...found, top: found.top ?? namesake(query, found, songs) };
  const top = r.top;
  const best = bestSong(query, songs, top);
  const old = top?.track;

  let better = false;
  if (best && best.t.videoId !== old?.videoId) {
    if (!top) better = true;
    // A little known song by someone else is a cover of the one in the video.
    else if (top.kind === 'video') better = !wantsVideo(query) && (best.score === 3 || best.plays >= HIT || askedTakes(query).length > 0 || isSongOf(best.t, old!));
    else if (!old) better = best.score >= 2 && !fits(query, top, best);
    else {
      const score = matchScore(query, old);
      const other = otherTake(query, old);
      // The top result itself often has no play count, but it's in the list too.
      const plays = Math.max(playCount(old.plays), ...songs.filter((t) => t.videoId === old.videoId || sameSong(t, old)).map((t) => playCount(t.plays)));
      better = other !== best.other ? other : best.score > score || (best.score === score && plays > 0 && best.plays > plays * 10);
    }
  }

  const first = better ? best!.t : old && !old.isVideo ? old : undefined;
  const list = songs.filter((t) => !first || (t.videoId !== first.videoId && !sameSong(t, first)));
  // What YouTube had on top stays, as the first of its list.
  if (better && old && !old.isVideo && !list.some((t) => t.videoId === old.videoId)) list.unshift(old);
  const videos = better && old?.isVideo && !r.videos.some((t) => t.videoId === old.videoId) ? [old, ...r.videos] : r.videos;

  const rank = (t: Track) => (otherTake(query, t) ? 2 : matchScore(query, t) >= 2 && playCount(t.plays) >= KNOWN ? 0 : 1);
  const sorted = list
    .filter((t, i) => list.findIndex((x) => sameSong(x, t)) === i)
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? playCount(b.plays) - playCount(a.plays) : 0));
  const out: SearchResults = { ...r, songs: sorted, videos: [...videos].sort((a, b) => Number(!!b.official) - Number(!!a.official)) };
  if (!better) return out;
  const t = best!.t;
  return {
    ...out,
    top: { kind: 'song', title: t.title, subtitle: ['Song', t.artists.map((a) => a.name).join(', '), t.album?.name].filter(Boolean).join(' • '), thumb: t.thumb, tracks: [], track: t },
  };
}
