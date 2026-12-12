// Finds the music video for a song. YouTube Music pairs songs with videos for
// signed-in listeners; otherwise we search for videos and only accept a clear match.
import type { Track } from './innertube/models';
import { cleanTitle } from './lyrics';
import { fold } from './tracklist';

/** Versions that aren't the song's own video, unless the song itself is one. */
const OTHER_VERSION =
  /\b(live|cover|karaoke|lyrics?|letra|lirik|subtitulad[ao]|remix|reaction|instrumental|acoustic|slowed|sped up|nightcore|tutorial|lesson|mashup|extended|8d|1 hour|legendado|traducid[ao]|tribute|behind the scenes|trailer|teaser)\b/;

const artistKey = (s: string) => fold(s).replace(/^the /, '').replace(/ ?(vevo|topic|official)$/, '').replace(/ /g, '');

/** "Artist - Title (Official Video)" → "title". */
function bareTitle(title: string, artists: string[]): string {
  let t = cleanTitle(title.replace(/\s*[([][^)\]]*\b(video|visuali[sz]er|audio|hd|hq|4k)\b[^)\]]*[)\]]/gi, ''));
  const dash = t.split(/\s+[-–—]\s+/);
  if (dash.length > 1 && artists.some((a) => artistKey(dash[0]).includes(a) || a.includes(artistKey(dash[0])))) t = dash.slice(1).join(' ');
  return fold(t);
}

export function pickVideo(song: Track, candidates: Track[]): Track | null {
  const artists = song.artists.map((a) => artistKey(a.name)).filter(Boolean);
  if (!artists.length) return null;
  const title = bareTitle(song.title, artists);
  const songText = fold(song.title);
  const scored = candidates
    .filter((c) => c.isVideo && c.videoId !== song.videoId)
    .map((c) => {
      const byArtist = c.artists.some((a) => artists.includes(artistKey(a.name)));
      if (!byArtist) return null; // fan uploads, covers, lyric channels
      const raw = fold(c.title);
      const version = raw.match(OTHER_VERSION)?.[0];
      if (version && !songText.includes(version)) return null;
      const own = songText.match(OTHER_VERSION)?.[0];
      if (own && !raw.includes(own)) return null;
      if (bareTitle(c.title, artists) !== title) return null;
      const gap = song.duration && c.duration ? Math.abs(song.duration - c.duration) : 30;
      if (gap > 240) return null;
      return { c, score: (c.official ? 1000 : 0) - gap };
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.c ?? null;
}

/**
 * Where to start the other version: the same moment, whatever their lengths. Past the
 * end of a shorter one, the same way through instead, so it doesn't end right away.
 */
export function carryOver(position: number, from: number | undefined, to: number | undefined): number {
  if (!to || position < to - 10) return position;
  return from ? Math.min(1, position / from) * to : 0;
}
