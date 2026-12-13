// Your playlists: the list in the side menu and the Library, and changing them.
import { engine, onEngineReady, onLoginChange } from './engine.svelte';
import { api, forget, LIKED_SONGS } from './innertube/api';
import type { Card, Track } from './innertube/models';
import { isLiked, toggleLike } from './likes.svelte';
import { nav } from './nav.svelte';
import { toast } from './toast.svelte';

const page = (id: string) => (id.startsWith('VL') ? id : `VL${id}`);
const songs = (n: number) => `${n} ${n === 1 ? 'song' : 'songs'}`;

class Playlists {
  private listed = $state<Card[]>([]);
  /** YouTube takes a moment to list a new playlist, and to drop a deleted one. */
  private made = $state<Card[]>([]);
  private gone = $state<string[]>([]);

  all = $derived([...this.made.filter((m) => !this.listed.some((c) => c.browseId === m.browseId)), ...this.listed].filter((c) => !this.gone.includes(c.browseId ?? '')));

  constructor() {
    onEngineReady(() => void this.load().catch(() => {}));
    onLoginChange(() => {
      this.listed = this.made = [];
      this.gone = [];
    });
  }

  async load() {
    if (!engine.loggedIn) return;
    this.listed = await api.library('playlists');
  }

  /** After a change, once YouTube has caught up. */
  private refreshSoon() {
    setTimeout(() => {
      forget('lib:playlists');
      void this.load().catch(() => {});
    }, 2500);
  }

  async create(title: string, first?: Track): Promise<void> {
    const id = await api.createPlaylist(title, first ? [first.videoId] : []);
    const card: Card = { kind: 'playlist', title, subtitle: songs(first ? 1 : 0), thumb: first?.thumb ?? '', browseId: page(id), playlistId: id, own: true };
    this.made = [card, ...this.made];
    this.refreshSoon();
    toast(first ? `Added to your new playlist “${title}”` : `Created “${title}”`);
    if (!first) nav.go({ name: 'collection', id: page(id), seed: card });
  }

  async delete(id: string, title: string): Promise<void> {
    await api.deletePlaylist(id);
    this.gone = [...this.gone, page(id)];
    forget(`col:${page(id)}`);
    nav.leave(page(id));
    this.refreshSoon();
    toast(`Deleted “${title}”`);
  }

  async add(id: string, title: string, t: Track): Promise<void> {
    if (page(id) === LIKED_SONGS) {
      // YouTube lists it with your playlists, but songs get in by liking them.
      if (!isLiked(t)) await toggleLike(t);
      if (!isLiked(t)) return; // it has said what went wrong
    } else if ((await api.addToPlaylist(id, t.videoId)) === 'duplicate') return toast(`It's already in “${title}”`);
    this.changed(id);
    toast(`Added to “${title}”`);
  }

  async remove(id: string, t: Track): Promise<void> {
    await api.removeFromPlaylist(id, t);
    forget(`col:${page(id)}`);
    this.refreshSoon();
  }

  /** Show the new song if that playlist is open. */
  private changed(id: string) {
    forget(`col:${page(id)}`);
    if (nav.route.name === 'collection' && nav.route.id === page(id)) nav.reload();
    this.refreshSoon();
  }
}

export const playlists = new Playlists();
