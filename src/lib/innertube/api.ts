// YouTube Music data, fetched through the hidden engine and parsed into models.
import { innertube } from '../engine.svelte';
import type { Account, ArtistPage, Card, Collection, HomeFeed, PlainLyrics, QueueResult, SearchResults, Track } from './models';
import {
  parseAccount, parseArtist, parseCollection, parseCollectionContinuation, parseHome, parseHomeContinuation, parseLibrary,
  parseLyrics, parseNext, parseSearch,
} from './parse';
import { rankSearch } from '../searchrank';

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

/** What the site sends when you press the "Songs" or "Videos" chip on a search. */
const SONG_FILTER = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D';
const VIDEO_FILTER = 'EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D';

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
    cached(`search:${query}`, async (): Promise<SearchResults> => {
      const [all, songs] = await Promise.all([
        innertube('search', { query }),
        // Only improves the order. Without "song", YouTube often leaves out the very song that
        // was typed ("oasis hello" had everything but Hello by Oasis).
        innertube('search', { query: `${query} song`, params: SONG_FILTER }).catch(() => null),
      ]);
      return rankSearch(query, parseSearch(all), parseSearch(songs).songs);
    }),

  /** Search limited to videos. */
  videos: (query: string) =>
    cached(`videos:${query}`, async (): Promise<Track[]> => parseSearch(await innertube('search', { query, params: VIDEO_FILTER })).videos),

  account: () => cached('account', async (): Promise<Account | undefined> => parseAccount(await innertube('account/account_menu'))),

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
