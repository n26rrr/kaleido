// The lyrics for a song, for Now Playing and the mini player.
import { api } from './innertube/api';
import type { Track } from './innertube/models';
import { fetchLyrics, type Lyrics } from './lyrics';
import { player } from './player/player.svelte';

const KEEP = 20;
const found = new Map<string, Lyrics>();

async function load(t: Track): Promise<Lyrics | null> {
  const l = await fetchLyrics({
    title: t.title,
    artist: t.artists[0]?.name ?? '',
    album: t.album?.name,
    duration: t.duration || player.duration || undefined,
  });
  if (l?.synced?.length) return l;
  // Fall back to the music service's own (unsynced) lyrics.
  try {
    const q = await api.next({ videoId: t.videoId });
    if (q.lyricsId) {
      const p = await api.lyrics(q.lyricsId);
      if (p) return { plain: p.text, source: p.source.replace(/^Source:\s*/, '') };
    }
  } catch {
    /* no lyrics */
  }
  return l;
}

export async function trackLyrics(t: Track): Promise<Lyrics | null> {
  const known = found.get(t.videoId);
  if (known) return known;
  const l = await load(t);
  if (l) {
    found.set(t.videoId, l);
    if (found.size > KEEP) found.delete(found.keys().next().value!);
  }
  return l;
}
