// Which songs are liked. YouTube says so next to almost every song it sends, so this
// fills itself as you browse (see onLikes in api.ts), plus your Liked songs at the start.
import { SvelteMap } from 'svelte/reactivity';
import { burst } from './burst';
import { engine, onEngineReady, onLoginChange } from './engine.svelte';
import { api, forget, LIKED_SONGS, onLikes } from './innertube/api';
import type { Track } from './innertube/models';
import { toast } from './toast.svelte';

const known = new SvelteMap<string, boolean>();
/** Changed here a moment ago: YouTube's answers can lag behind that. */
const fresh = new Map<string, number>();
const LAG = 30_000;
/** Pages of Liked songs (about 100 each) read at the start. */
const PAGES = 5;

export const isLiked = (t: Track | undefined) => !!t && known.get(t.videoId) === true;

function learn(found: Record<string, boolean>) {
  for (const [id, on] of Object.entries(found)) {
    if (Date.now() - (fresh.get(id) ?? -Infinity) < LAG) continue;
    if (known.get(id) !== on) known.set(id, on);
  }
}

export async function toggleLike(t: Track) {
  if (!engine.loggedIn) return toast('Sign in to like songs');
  const on = !isLiked(t);
  known.set(t.videoId, on);
  fresh.set(t.videoId, Date.now());
  if (on) burst();
  try {
    await api.like(t.videoId, on);
    forget(`col:${LIKED_SONGS}`);
  } catch {
    known.set(t.videoId, !on);
    fresh.delete(t.videoId);
    toast(on ? "Couldn't like that song. Try again" : "Couldn't remove that like. Try again");
  }
}

let loading = false;
async function loadLiked() {
  if (loading) return;
  loading = true;
  try {
    let { tracks, continuation } = await api.collection(LIKED_SONGS);
    for (let page = 1; ; page++) {
      learn(Object.fromEntries(tracks.map((t) => [t.videoId, true])));
      if (!continuation || page >= PAGES || !engine.loggedIn) break;
      ({ tracks, continuation } = await api.collectionMore(continuation));
    }
  } catch {
    /* songs still say it themselves as they turn up */
  } finally {
    loading = false;
  }
}

onLikes(learn);
onEngineReady(() => {
  if (engine.loggedIn) void loadLiked();
});
onLoginChange(() => {
  known.clear();
  fresh.clear();
});
