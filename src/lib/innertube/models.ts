export interface Ref {
  id?: string;
  name: string;
}

export interface Track {
  videoId: string;
  title: string;
  artists: Ref[];
  album?: Ref;
  /** seconds */
  duration?: number;
  thumb: string;
  isVideo?: boolean;
  /** An official music video, rather than someone's upload. */
  official?: boolean;
  /** This song's music video, when YouTube Music pairs them (signed in). */
  video?: Track;
  plays?: string;
  /** This entry's id within a playlist of yours, needed to take it out again. */
  setVideoId?: string;
}

export type CardKind = 'album' | 'single' | 'playlist' | 'artist' | 'song' | 'video' | 'other';

export interface Card {
  kind: CardKind;
  title: string;
  subtitle: string;
  thumb: string;
  browseId?: string;
  /** For quick-play of albums/playlists from a card. */
  playlistId?: string;
  /** Songs and videos shown as cards. */
  track?: Track;
  /** A playlist of yours, which you can change and delete. */
  own?: boolean;
}

export interface Shelf {
  title: string;
  strapline?: string;
  cards: Card[];
  tracks: Track[];
}

export interface HomeFeed {
  shelves: Shelf[];
  continuation?: string;
}

export interface Collection {
  kind: 'album' | 'playlist';
  id: string;
  title: string;
  subtitle: string;
  secondSubtitle: string;
  description: string;
  thumb: string;
  artists: Ref[];
  tracks: Track[];
  continuation?: string;
  /** A playlist of yours, which you can change and delete. */
  own?: boolean;
}

/** A playlist songs can be added to. */
export interface PlaylistChoice {
  id: string;
  title: string;
  thumb: string;
  /** The song is already in there, as far as YouTube says (it often doesn't). */
  has: boolean;
}

export interface ArtistPage {
  id: string;
  name: string;
  thumb: string;
  description: string;
  audience: string;
  topSongs: Track[];
  /** The list with all their songs. */
  songsId?: string;
  shelves: Shelf[];
  radio?: { videoId?: string; playlistId?: string };
}

export interface SearchResults {
  top?: Card & { tracks: Track[] };
  songs: Track[];
  videos: Track[];
  albums: Card[];
  artists: Card[];
  playlists: Card[];
}

/** What YouTube offers while you type. */
export interface Suggestions {
  /** Searches: the typed part comes first, then the rest of the suggestion. */
  queries: { query: string; typed: string; rest: string }[];
  /** Artists, songs, albums and playlists that fit already. */
  items: Card[];
}

/** A tile on the Moods and genres grid. */
export interface Mood {
  title: string;
  /** The tile's stripe, as #rrggbb. */
  color: string;
  params: string;
}

export interface MoodPage {
  title: string;
  shelves: Shelf[];
}

export interface QueueResult {
  tracks: Track[];
  playlistId?: string;
  lyricsId?: string;
  continuation?: string;
}

export interface Account {
  name: string;
  /** Email or @handle, as YouTube shows it. */
  detail: string;
  photo: string;
}

export interface PlainLyrics {
  text: string;
  source: string;
}
