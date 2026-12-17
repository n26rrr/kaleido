// YouTube Music data, fetched through the hidden engine and parsed into models.
import { call, engine, innertube as request } from '../engine.svelte';
import type { Lyrics } from '../lyrics';
import type { Account, ArtistPage, Card, Collection, HomeFeed, PlainLyrics, PlaylistChoice, QueueResult, SearchResults, Shelf, Track } from './models';
import {
  likesIn, parseAccount, parseArtist, parseCollection, parseCollectionContinuation, parseHistory, parseHome, parseHomeContinuation,
  parseLibrary, parseLyrics, parseMood, parseMoods, parseNext, parsePlaylistChoices, parseSearch, parseSuggestions, parseTimedLyrics,
} from './parse';
import { artistToAsk, fitting, rankSearch, songHints } from '../searchrank';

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
/** Ask YouTube again next time, after changing something. */
export const forget = (key: string) => void cache.delete(key);

let likesFound: (likes: Record<string, boolean>) => void = () => {};
/** Told about every song in every answer that says whether you like it. */
export const onLikes = (fn: typeof likesFound) => void (likesFound = fn);

async function innertube(endpoint: string, body?: Record<string, unknown>) {
  const answer = await request<any>(endpoint, body); // eslint-disable-line @typescript-eslint/no-explicit-any
  if (engine.loggedIn) likesFound(likesIn(answer));
  return answer;
}

const browse = (body: Record<string, unknown>) => innertube('browse', body);

/** What the site sends when you press the "Songs" or "Videos" chip on a search. */
const SONG_FILTER = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D';
const VIDEO_FILTER = 'EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D';

export const LIKED_SONGS = 'VLLM';
/** Pages are "VL" + the playlist's id. */
const bare = (id: string) => id.replace(/^VL/, '');

export const LIBRARY_IDS = {
  playlists: 'FEmusic_liked_playlists',
  albums: 'FEmusic_liked_albums',
  artists: 'FEmusic_library_corpus_track_artists',
} as const;

/** An artist's songs that are what was typed: from their page, or else their whole list. */
async function songsOf(artistId: string, query: string): Promise<Track[]> {
  const page = await api.artist(artistId);
  const top = fitting(query, page.topSongs);
  if (top.length || !page.songsId) return top;
  return fitting(query, (await api.collection(page.songsId)).tracks);
}

export const api = {
  home: () => cached('home', async () => parseHome(await browse({ browseId: 'FEmusic_home' }))),

  homeMore: async (token: string): Promise<HomeFeed> =>
    parseHomeContinuation(await innertube(`browse?ctoken=${token}&continuation=${token}&type=next`)),

  search: (query: string) =>
    cached(`search:${query}`, async (): Promise<SearchResults> => {
      // These only improve the order, so they may fail.
      const songs = async (q: string) => parseSearch(await innertube('search', { query: q, params: SONG_FILTER }).catch(() => null)).songs;
      const [all, ...found] = await Promise.all([
        innertube('search', { query }).then(parseSearch),
        // Each often leaves out the very song that was typed: without "song", Hello by Oasis
        // ("oasis hello"); with it, Hello by the Beatles.
        songs(query),
        songs(`${query} song`),
      ]);
      const known = found.flat();
      known.push(...(await Promise.all(songHints(query, all, known).map(songs))).flat());
      const artist = artistToAsk(query, all, known);
      if (artist) known.push(...(await songsOf(artist.browseId!, query).catch(() => [])));
      return rankSearch(query, all, known);
    }),

  /** What to offer while a search is typed. */
  suggest: (input: string) => cached(`suggest:${input}`, async () => parseSuggestions(await innertube('music/get_search_suggestions', { input }))),

  moods: () => cached('moods', async () => parseMoods(await browse({ browseId: 'FEmusic_moods_and_genres' }))),

  mood: (params: string) =>
    cached(`mood:${params}`, async () => parseMood(await browse({ browseId: 'FEmusic_moods_and_genres_category', params }))),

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

  /** The same lyrics with the time of every line, when YouTube has them. */
  timedLyrics: async (browseId: string): Promise<Lyrics | null> => parseTimedLyrics(await call('lyrics', { browseId })),

  library: (kind: keyof typeof LIBRARY_IDS) =>
    cached(`lib:${kind}`, async (): Promise<Card[]> => parseLibrary(await browse({ browseId: LIBRARY_IDS[kind] }))),

  like: (videoId: string, on: boolean) => innertube(on ? 'like/like' : 'like/removelike', { target: { videoId } }),

  history: async (): Promise<Shelf[]> => parseHistory(await browse({ browseId: 'FEmusic_history' })),

  // ---------------------------------------------------------- your playlists

  /** The playlists you can add this song to. */
  playlistChoices: async (videoId: string): Promise<PlaylistChoice[]> =>
    parsePlaylistChoices(await innertube('playlist/get_add_to_playlist', { videoIds: [videoId] })),

  /** Returns the new playlist's id. Private, like YouTube's own default. */
  createPlaylist: async (title: string, videoIds: string[] = []): Promise<string> => {
    const r = await innertube('playlist/create', { title, privacyStatus: 'PRIVATE', videoIds });
    if (!r?.playlistId) throw new Error('YouTube gave no answer');
    return r.playlistId;
  },

  deletePlaylist: (id: string) => innertube('playlist/delete', { playlistId: bare(id) }),

  addToPlaylist: async (id: string, videoId: string): Promise<'added' | 'duplicate'> => {
    const r = await editPlaylist(id, { action: 'ACTION_ADD_VIDEO', addedVideoId: videoId });
    if (r?.status === 'STATUS_SUCCEEDED') return 'added';
    // Already in there: YouTube asks whether to add it again.
    if (/confirmDialog|DEDUPE/.test(JSON.stringify(r ?? ''))) return 'duplicate';
    throw new Error('YouTube refused');
  },

  removeFromPlaylist: async (id: string, t: Track) => {
    const r = await editPlaylist(id, { action: 'ACTION_REMOVE_VIDEO', setVideoId: t.setVideoId, removedVideoId: t.videoId });
    if (r?.status !== 'STATUS_SUCCEEDED') throw new Error('YouTube refused');
  },
};

const editPlaylist = (id: string, action: Record<string, unknown>) =>
  innertube('browse/edit_playlist', { playlistId: bare(id), actions: [action] });
