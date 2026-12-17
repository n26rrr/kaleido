// Tiny history-stack router (no URLs needed inside a desktop app).
import { clearCache } from './innertube/api';
import type { Card, Track } from './innertube/models';
import { player } from './player/player.svelte';
import { topResultAction } from './topresult';
import { ui } from './ui.svelte';
import type { SearchResults } from './innertube/models';

export type Route =
  | { name: 'home' }
  | { name: 'search'; q: string }
  | { name: 'library'; tab?: 'playlists' | 'albums' | 'artists' }
  | { name: 'collection'; id: string; seed?: Card }
  | { name: 'artist'; id: string; seed?: Card }
  | { name: 'history'; from?: 'here' | 'youtube' }
  | { name: 'mood'; params: string; title: string }
  | { name: 'settings' };

class Nav {
  stack = $state<Route[]>([{ name: 'home' }]);
  index = $state(0);
  route = $derived(this.stack[this.index]);
  canBack = $derived(this.index > 0);
  canForward = $derived(this.index < this.stack.length - 1);
  /** Incremented to force the current view to reload (e.g. after sign-in). */
  epoch = $state(0);

  go(r: Route) {
    const cur = this.route;
    if (JSON.stringify({ ...cur, seed: undefined }) === JSON.stringify({ ...r, seed: undefined })) return;
    this.stack = [...this.stack.slice(0, this.index + 1), r];
    this.index++;
  }
  /** Replace the current entry (used while typing a search). */
  replace(r: Route) {
    const s = [...this.stack];
    s[this.index] = r;
    this.stack = s;
  }
  /** Forget a page that no longer exists, like a deleted playlist. */
  leave(id: string) {
    const here = this.route.name === 'collection' && this.route.id === id;
    const keep = (r: Route) => !(r.name === 'collection' && r.id === id);
    const before = this.stack.slice(0, this.index).filter(keep);
    const after = this.stack.slice(this.index + 1).filter(keep);
    this.stack = [...before, here ? { name: 'library' } : this.route, ...after];
    this.index = before.length;
  }
  back() { if (this.canBack) this.index--; }
  forward() { if (this.canForward) this.index++; }
  reload() { this.epoch++; }
  /** Fetch the current page again. */
  refresh() {
    clearCache();
    this.reload();
  }
}

export const nav = new Nav();

export function openCard(card: Card) {
  switch (card.kind) {
    case 'album':
    case 'single':
    case 'playlist':
      if (card.browseId) nav.go({ name: 'collection', id: card.browseId, seed: card });
      break;
    case 'artist':
      if (card.browseId) nav.go({ name: 'artist', id: card.browseId, seed: card });
      break;
    case 'video':
      if (card.track) watch(card.track);
      break;
    case 'song':
      if (card.track) void player.playRadio(card.track);
      break;
  }
}

/** Play a music video and open it. */
export function watch(track: Track) {
  ui.nowPlaying = true;
  void player.playRadio(track, true);
}

/** The Play button on the top search result. */
export function playTop(top: NonNullable<SearchResults['top']>) {
  const a = topResultAction(top);
  if (a.play === 'list') return void player.playList(a.tracks);
  if (a.play === 'track' && top.kind === 'video') return watch(a.track);
  if (a.play === 'track') return void player.playRadio(a.track);
  void quickPlay(top);
}

/** The round play button on a card: start it without navigating. */
export async function quickPlay(card: Card) {
  if (card.track && card.kind === 'video') return watch(card.track);
  if (card.track) return player.playRadio(card.track);
  if (card.playlistId) return player.playPlaylistId(card.playlistId);
  if (card.browseId && (card.kind === 'album' || card.kind === 'single' || card.kind === 'playlist')) {
    const { api } = await import('./innertube/api');
    const c = await api.collection(card.browseId);
    return player.playList(c.tracks);
  }
  openCard(card);
}

export function openArtist(ref: { id?: string; name: string }) {
  if (ref.id) nav.go({ name: 'artist', id: ref.id });
  else nav.go({ name: 'search', q: ref.name });
}

export const artistNames = (t: Track) => t.artists.map((a) => a.name).join(', ');
