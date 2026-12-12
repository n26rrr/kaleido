// Tiny history-stack router (no URLs needed inside a desktop app).
import type { Card, Track } from './innertube/models';
import { player } from './player/player.svelte';

export type Route =
  | { name: 'home' }
  | { name: 'search'; q: string }
  | { name: 'library'; tab?: 'playlists' | 'albums' | 'artists' }
  | { name: 'collection'; id: string; seed?: Card }
  | { name: 'artist'; id: string; seed?: Card };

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
  back() { if (this.canBack) this.index--; }
  forward() { if (this.canForward) this.index++; }
  reload() { this.epoch++; }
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
    case 'song':
    case 'video':
      if (card.track) void player.playRadio(card.track);
      break;
  }
}

/** The round play button on a card: start it without navigating. */
export async function quickPlay(card: Card) {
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
