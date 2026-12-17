// The lyrics for what's playing, for Now Playing and the mini player. YouTube's own timed
// lyrics come first: they belong to the exact recording. LRCLIB's are next, but only for a
// version of the same length. Anything else is shown without following along.
import { api } from './innertube/api';
import type { QueueResult, Track } from './innertube/models';
import { fetchLyrics, SAME_LENGTH, type Lyrics } from './lyrics';
import { player } from './player/player.svelte';

const KEEP = 20;
const found = new Map<string, Lyrics>();

const none = () => null;

/** The music video of `song`: the same words, but often with an intro or a break in between. */
async function forVideo(video: Track, length: number | undefined, song: Track): Promise<Lyrics | null> {
  const l = await trackLyrics(song);
  if (!l?.synced?.length) return l;
  const q = await api.next({ videoId: song.videoId }).catch(none);
  const songLength = lengthOf(song, q);
  if (length && songLength && Math.abs(length - songLength) <= SAME_LENGTH) return l;
  const own = length ? await fetchLyrics({ title: song.title, artist: song.artists[0]?.name ?? '', duration: length }) : null;
  if (own?.synced?.length) return own;
  return { plain: l.plain ?? l.synced.map((x) => x.text).join('\n'), source: l.source };
}

/** Search results come without a length; YouTube's answer about the song has it. */
function lengthOf(t: Track, q: QueueResult | null): number | undefined {
  const playing = (player.sounding ?? player.current)?.videoId === t.videoId ? player.duration : 0;
  return q?.tracks.find((x) => x.videoId === t.videoId)?.duration || t.duration || playing || undefined;
}

async function load(t: Track, song: Track): Promise<Lyrics | null> {
  const q = await api.next({ videoId: t.videoId }).catch(none);
  if (q?.lyricsId) {
    const timed = await api.timedLyrics(q.lyricsId).catch(none);
    if (timed) return timed;
  }
  const duration = lengthOf(t, q);
  if (t.videoId !== song.videoId) return forVideo(t, duration, song);
  const l = await fetchLyrics({ title: t.title, artist: t.artists[0]?.name ?? '', album: t.album?.name, duration });
  if (l?.synced?.length || !q?.lyricsId) return l;
  const p = await api.lyrics(q.lyricsId).catch(none);
  return p ? { plain: p.text, source: p.source.replace(/^Source:\s*/, '') } : l;
}

/** `t` is what's playing: `song` itself, or its music video. */
export async function trackLyrics(t: Track, song: Track = t): Promise<Lyrics | null> {
  const known = found.get(t.videoId);
  if (known) return known;
  const l = await load(t, song);
  if (l) {
    found.set(t.videoId, l);
    if (found.size > KEEP) found.delete(found.keys().next().value!);
  }
  return l;
}
