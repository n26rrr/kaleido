// YouTube Music data, fetched through the hidden engine and parsed into models.
import { innertube } from '../engine.svelte';
import type { ArtistPage, Card, Collection, HomeFeed, PlainLyrics, QueueResult, SearchResults, Track } from './models';
import {
  parseArtist, parseCollection, parseCollectionContinuation, parseHome, parseHomeContinuation, parseLibrary,
  parseLyrics, parseNext, parseSearch,
} from './parse';

const cache = new Map<string, { at: number; value: unknown }>();
const TTL = 5 * 60_000;

/** Short-lived cache so back/forward navigation is instant. */
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

export const clearCache = () => cache.clear();

const browse = (body: Record<string, unknown>) => innertube('browse', body);

export const LIBRARY_IDS = {
  playlists: 'FEmusic_liked_playlists',
  albums: 'FEmusic_liked_albums',
  artists: 'FEmusic_library_corpus_track_artists',
} as const;

export const api = {
  home: () => cached('home', async () => parseHome(await browse({ browseId: 'FEmusic_home' }))),

  homeMore: async (token: string): Promise<HomeFeed> =>
    parseHomeContinuation(await innertube(`browse?ctoken=${token}&continuation=${token}&type=next`)),

  search: (query: string) =>
    cached(`search:${query}`, async (): Promise<SearchResults> => parseSearch(await innertube('search', { query }))),

  collection: (id: string) =>
    cached(`col:${id}`, async (): Promise<Collection> => parseCollection(await browse({ browseId: id }), id)),

  collectionMore: async (token: string): Promise<{ tracks: Track[]; continuation?: string }> =>
    parseCollectionContinuation(await browse({ continuation: token })),

  artist: (id: string) =>
    cached(`artist:${id}`, async (): Promise<ArtistPage> => parseArtist(await browse({ browseId: id }), id)),

  /** Up-next queue: a radio for a single song, or the tracks of a playlist/mix. */
  next: async (q: { videoId?: string; playlistId?: string }): Promise<QueueResult> =>
    parseNext(await innertube('next', { ...q, isAudioOnly: true, enablePersistentPlaylistPanel: true })),

  nextMore: async (token: string, playlistId?: string): Promise<QueueResult> =>
    parseNext(await innertube('next', { continuation: token, playlistId, isAudioOnly: true, enablePersistentPlaylistPanel: true })),

  lyrics: (browseId: string) =>
    cached(`lyr:${browseId}`, async (): Promise<PlainLyrics | undefined> => parseLyrics(await browse({ browseId }))),

  library: (kind: keyof typeof LIBRARY_IDS) =>
    cached(`lib:${kind}`, async (): Promise<Card[]> => parseLibrary(await browse({ browseId: LIBRARY_IDS[kind] }))),

  like: (videoId: string, on: boolean) => innertube(on ? 'like/like' : 'like/removelike', { target: { videoId } }),
};
