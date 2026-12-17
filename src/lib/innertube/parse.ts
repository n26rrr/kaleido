// Pure parsers: InnerTube (WEB_REMIX) JSON → clean models. No I/O here, so every
// function is tested against captured fixtures in tests/. When YouTube Music changes
// its response shapes, this is the only file that should need editing.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { tidyLines, type LyricLine, type Lyrics } from '../lyrics';
import type {
  Account, ArtistPage, Card, CardKind, Collection, HomeFeed, Mood, MoodPage, PlainLyrics, PlaylistChoice, QueueResult, Ref, SearchResults, Shelf, Suggestions, Track,
} from './models';

// ---------------------------------------------------------------- helpers

export const text = (o: any): string =>
  o?.runs ? o.runs.map((r: any) => r.text).join('') : (o?.simpleText ?? '');

const pageType = (be: any): string | undefined =>
  be?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;

const musicVideoType = (we: any): string | undefined =>
  we?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType;

function thumbsOf(r: any): any[] {
  return (
    r?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    r?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails ||
    r?.thumbnail?.thumbnails ||
    []
  );
}

export const bestThumb = (r: any): string => thumbsOf(r).at(-1)?.url ?? '';

/** Re-request a Google image at a given square size (googleusercontent supports this). */
export function sized(url: string, px: number): string {
  if (!url) return url;
  if (/googleusercontent\.com|ggpht\.com/.test(url)) {
    if (/=w\d+-h\d+/.test(url)) return url.replace(/=w\d+-h\d+[^/]*$/, `=w${px}-h${px}-l90-rj`);
    if (/=s\d+/.test(url)) return url.replace(/=s\d+[^/]*$/, `=s${px}`);
    return `${url}=w${px}-h${px}-l90-rj`;
  }
  return url;
}

export function parseDuration(s: string | undefined): number | undefined {
  if (!s || !/^\d+(:\d{1,2})+$/.test(s.trim())) return undefined;
  return s.trim().split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
}

const TYPE_LABELS = new Set(['Song', 'Video', 'Album', 'Single', 'EP', 'Artist', 'Playlist', 'Episode', 'Podcast', 'Profile']);
const SEP = /^\s*[•·&,]\s*$|^\s*$/;
const STAT = /\b(plays|views|subscribers|monthly audience|songs?|minutes?|hours?)\b/i;

/** Artist/album refs from byline runs; falls back to plain-text artist names. */
function refsFromRuns(runs: any[]): { artists: Ref[]; album?: Ref; typeLabel?: string; plays?: string; duration?: number } {
  const artists: Ref[] = [];
  let album: Ref | undefined;
  let typeLabel: string | undefined;
  let plays: string | undefined;
  let duration: number | undefined;
  const plain: string[] = [];
  runs.forEach((run, i) => {
    const t: string = run.text ?? '';
    const be = run.navigationEndpoint?.browseEndpoint;
    const pt = pageType(be);
    if (pt === 'MUSIC_PAGE_TYPE_ARTIST' || pt === 'MUSIC_PAGE_TYPE_USER_CHANNEL') artists.push({ id: be.browseId, name: t });
    else if (pt === 'MUSIC_PAGE_TYPE_ALBUM') album = { id: be.browseId, name: t };
    else if (i === 0 && TYPE_LABELS.has(t)) typeLabel = t;
    else if (parseDuration(t) !== undefined) duration = parseDuration(t);
    else if (STAT.test(t)) plays = t.trim();
    else if (!SEP.test(t) && !/^\d{4}$/.test(t.trim())) plain.push(t.trim());
  });
  // No linked artists: the first plain segment is the artist text ("A, B & C").
  if (!artists.length && plain.length) {
    for (const name of plain[0].split(/\s*(?:,|&)\s*/)) if (name) artists.push({ name });
  }
  return { artists, album, typeLabel, plays, duration };
}

function cardKind(pt: string | undefined, subtitle: string): CardKind {
  switch (pt) {
    case 'MUSIC_PAGE_TYPE_ALBUM':
    case 'MUSIC_PAGE_TYPE_AUDIOBOOK':
      return /^(Single|EP)\b/.test(subtitle) ? 'single' : 'album';
    case 'MUSIC_PAGE_TYPE_PLAYLIST':
      return 'playlist';
    case 'MUSIC_PAGE_TYPE_ARTIST':
    case 'MUSIC_PAGE_TYPE_USER_CHANNEL':
      return 'artist';
    default:
      return 'other';
  }
}

const isOfficial = (t?: string) => t === 'MUSIC_VIDEO_TYPE_OMV' || t === 'MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC';
const isVideoType = (t?: string) => isOfficial(t) || t === 'MUSIC_VIDEO_TYPE_UGC';

/** Calls `visit` on every object in a response, whatever page it belongs to. */
function walk(o: any, visit: (o: any) => void) {
  if (!o || typeof o !== 'object') return;
  if (!Array.isArray(o)) visit(o);
  for (const k in o) walk(o[k], visit);
}

/** The songs in a response that say whether you like them. Works on any page. */
export function likesIn(j: any): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  walk(j, (o) => {
    const b = o.likeButtonRenderer;
    if (b?.target?.videoId && b.likeStatus) out[b.target.videoId] = b.likeStatus === 'LIKE';
    // A menu entry instead of a button: it offers the opposite of what's set now.
    const m = o.toggleMenuServiceItemRenderer;
    const now = m?.defaultServiceEndpoint?.likeEndpoint;
    const then = m?.toggledServiceEndpoint?.likeEndpoint;
    const id = now?.target?.videoId;
    if (!id || id in out) return;
    if (now.status === 'LIKE') out[id] = false;
    else if (now.status === 'INDIFFERENT' && then?.status === 'LIKE') out[id] = true;
  });
  return out;
}

/** Only your own playlists come with a way to edit or delete them. */
function isOwn(menu: any): boolean {
  let own = false;
  walk(menu, (o) => {
    if (o.deletePlaylistEndpoint || o.playlistEditorEndpoint) own = true;
  });
  return own;
}

// ---------------------------------------------------------------- items

interface ItemCtx {
  thumb?: string;
  artists?: Ref[];
  album?: Ref;
}

/** musicResponsiveListItemRenderer → a playable Track or a navigable Card. */
export function parseListItem(r: any, ctx: ItemCtx = {}): { track?: Track; card?: Card } {
  const cols: any[] = (r.flexColumns || []).map((c: any) => c.musicResponsiveListItemFlexColumnRenderer?.text);
  const title = text(cols[0]);
  if (!title) return {};
  const bylineRuns = cols.slice(1).flatMap((c) => c?.runs || []);
  const meta = refsFromRuns(bylineRuns);
  const playEp =
    r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint;
  const titleWatch = cols[0]?.runs?.[0]?.navigationEndpoint?.watchEndpoint;
  const videoId: string | undefined = r.playlistItemData?.videoId || playEp?.watchEndpoint?.videoId || titleWatch?.videoId;
  const be = r.navigationEndpoint?.browseEndpoint;
  const thumb = bestThumb(r) || ctx.thumb || '';

  if (videoId && !be) {
    const duration =
      parseDuration(text(r.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text)) ?? meta.duration;
    const vType = musicVideoType(playEp?.watchEndpoint || titleWatch);
    return {
      track: {
        videoId,
        title,
        artists: meta.artists.length ? meta.artists : (ctx.artists ?? []),
        album: meta.album ?? ctx.album,
        duration,
        thumb,
        isVideo: meta.typeLabel === 'Video' || meta.typeLabel === 'Episode' || isVideoType(vType),
        official: isOfficial(vType) || undefined,
        plays: meta.plays,
        setVideoId: r.playlistItemData?.playlistSetVideoId,
      },
    };
  }
  if (be) {
    const subtitle = bylineRuns.map((x: any) => x.text).join('');
    return {
      card: {
        kind: cardKind(pageType(be), subtitle),
        title,
        subtitle: subtitle.replace(/^(Album|Single|EP|Artist|Playlist|Profile|Podcast) • /, ''),
        thumb,
        browseId: be.browseId,
        playlistId: playEp?.watchPlaylistEndpoint?.playlistId,
        own: isOwn(r.menu) || undefined,
      },
    };
  }
  return {};
}

/** musicTwoRowItemRenderer → Card (albums, playlists, artists, or a song/video). */
export function parseTwoRow(r: any): Card | undefined {
  const title = text(r.title);
  if (!title) return undefined;
  const subtitle = text(r.subtitle);
  const be = r.navigationEndpoint?.browseEndpoint;
  const we = r.navigationEndpoint?.watchEndpoint;
  const thumb = bestThumb(r);
  const playlistId =
    r.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
      ?.watchPlaylistEndpoint?.playlistId;
  if (we?.videoId) {
    const meta = refsFromRuns(r.subtitle?.runs || []);
    const isVideo = isVideoType(musicVideoType(we)) || meta.typeLabel === 'Video';
    return {
      kind: isVideo ? 'video' : 'song',
      title,
      subtitle,
      thumb,
      track: { videoId: we.videoId, title, artists: meta.artists, album: meta.album, thumb, isVideo, official: isOfficial(musicVideoType(we)) || undefined, plays: meta.plays },
    };
  }
  if (!be) return undefined;
  return { kind: cardKind(pageType(be), subtitle), title, subtitle, thumb, browseId: be.browseId, playlistId, own: isOwn(r.menu) || undefined };
}

function parseShelfItems(contents: any[], ctx: ItemCtx = {}): { cards: Card[]; tracks: Track[] } {
  const cards: Card[] = [];
  const tracks: Track[] = [];
  for (const it of contents || []) {
    if (it.musicTwoRowItemRenderer) {
      const c = parseTwoRow(it.musicTwoRowItemRenderer);
      if (c) cards.push(c);
    } else if (it.musicResponsiveListItemRenderer) {
      const { track, card } = parseListItem(it.musicResponsiveListItemRenderer, ctx);
      if (track) tracks.push(track);
      if (card) cards.push(card);
    }
  }
  return { cards, tracks };
}

/** Section list contents → shelves (carousels and list shelves); other renderers are skipped. */
export function parseShelves(sections: any[]): Shelf[] {
  const shelves: Shelf[] = [];
  for (const s of sections || []) {
    const car = s.musicCarouselShelfRenderer;
    const list = s.musicShelfRenderer;
    if (car) {
      const h = car.header?.musicCarouselShelfBasicHeaderRenderer;
      const items = parseShelfItems(car.contents);
      if (items.cards.length || items.tracks.length)
        shelves.push({ title: text(h?.title), strapline: text(h?.strapline) || undefined, ...items });
    } else if (list) {
      const items = parseShelfItems(list.contents);
      if (items.cards.length || items.tracks.length) shelves.push({ title: text(list.title), ...items });
    }
  }
  return shelves;
}

// ---------------------------------------------------------------- pages

const firstTabSections = (j: any): any[] =>
  j?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];

export function parseHome(j: any): HomeFeed {
  const sl = j?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer;
  return {
    shelves: parseShelves(sl?.contents ?? []),
    continuation: sl?.continuations?.[0]?.nextContinuationData?.continuation,
  };
}

export function parseHomeContinuation(j: any): HomeFeed {
  const c = j?.continuationContents?.sectionListContinuation;
  return {
    shelves: parseShelves(c?.contents ?? []),
    continuation: c?.continuations?.[0]?.nextContinuationData?.continuation,
  };
}

export function parseSearch(j: any): SearchResults {
  const out: SearchResults = { songs: [], videos: [], albums: [], artists: [], playlists: [] };
  const sections: any[] =
    j?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];
  for (const s of sections) {
    const card = s.musicCardShelfRenderer;
    if (card && !out.top) {
      const be = card.onTap?.browseEndpoint ?? card.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint;
      const we = card.onTap?.watchEndpoint ?? card.title?.runs?.[0]?.navigationEndpoint?.watchEndpoint;
      const subtitle = text(card.subtitle);
      const title = text(card.title);
      const thumb = bestThumb(card);
      const tracks = parseShelfItems(card.contents).tracks;
      if (we?.videoId) {
        const meta = refsFromRuns(card.subtitle?.runs || []);
        const vType = musicVideoType(we);
        const isVideo = meta.typeLabel === 'Video' || isVideoType(vType);
        out.top = { kind: isVideo ? 'video' : 'song', title, subtitle, thumb, tracks,
          track: { videoId: we.videoId, title, artists: meta.artists, album: meta.album, duration: meta.duration, thumb,
            isVideo, official: isOfficial(vType) || undefined } };
      } else {
        out.top = { kind: cardKind(pageType(be), subtitle.replace(/^\w+ • /, '')), title,
          subtitle: subtitle.replace(/^(Artist|Album|Playlist) • /, ''), thumb, browseId: be?.browseId, tracks };
      }
      continue;
    }
    const items: any[] = s.itemSectionRenderer?.contents ?? s.musicShelfRenderer?.contents ?? [];
    for (const it of items) {
      const r = it.musicResponsiveListItemRenderer;
      if (!r) continue;
      const { track, card: c } = parseListItem(r);
      if (track) (track.isVideo ? out.videos : out.songs).push(track);
      else if (c) {
        if (c.kind === 'album' || c.kind === 'single') out.albums.push(c);
        else if (c.kind === 'artist' && r.navigationEndpoint?.browseEndpoint && pageType(r.navigationEndpoint.browseEndpoint) === 'MUSIC_PAGE_TYPE_ARTIST') out.artists.push(c);
        else if (c.kind === 'playlist') out.playlists.push(c);
      }
    }
  }
  return out;
}

export function parseSuggestions(j: any): Suggestions {
  const out: Suggestions = { queries: [], items: [] };
  for (const s of j?.contents ?? []) {
    for (const it of s.searchSuggestionsSectionRenderer?.contents ?? []) {
      const q = it.searchSuggestionRenderer ?? it.historySuggestionRenderer;
      if (q) {
        const runs: any[] = q.suggestion?.runs ?? [];
        const query: string = q.navigationEndpoint?.searchEndpoint?.query ?? runs.map((r) => r.text).join('');
        const typed = runs.filter((r) => r.bold).map((r) => r.text).join('');
        if (query) out.queries.push({ query, typed, rest: runs.filter((r) => !r.bold).map((r) => r.text).join('') });
        continue;
      }
      const r = it.musicResponsiveListItemRenderer;
      if (!r) continue;
      const { track, card } = parseListItem(r);
      if (card) out.items.push(card);
      else if (track) {
        const by = [track.isVideo ? 'Video' : 'Song', track.artists.map((a) => a.name).join(', ')].filter(Boolean).join(' • ');
        out.items.push({ kind: track.isVideo ? 'video' : 'song', title: track.title, subtitle: by, thumb: track.thumb, track });
      }
    }
  }
  return out;
}

/** The Moods and genres page: groups of tiles. */
export function parseMoods(j: any): { title: string; moods: Mood[] }[] {
  const sections: any[] = j?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];
  return sections
    .map((s) => s.gridRenderer)
    .filter(Boolean)
    .map((g) => ({
      title: text(g.header?.gridHeaderRenderer?.title),
      moods: (g.items ?? [])
        .map((i: any) => i.musicNavigationButtonRenderer)
        .filter((b: any) => b?.clickCommand?.browseEndpoint?.params)
        .map((b: any): Mood => ({
          title: text(b.buttonText),
          color: '#' + ((b.solid?.leftStripeColor ?? 0) & 0xffffff).toString(16).padStart(6, '0'),
          params: b.clickCommand.browseEndpoint.params,
        })),
    }))
    .filter((g) => g.title && g.moods.length);
}

export function parseMood(j: any): MoodPage {
  return { title: text(j?.header?.musicHeaderRenderer?.title), shelves: parseShelves(firstTabSections(j)) };
}

export function parseCollection(j: any, id: string): Collection {
  const kind: Collection['kind'] = id.startsWith('MPRE') ? 'album' : 'playlist';
  const two = j?.contents?.twoColumnBrowseResultsRenderer;
  const headerWrap = two?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0];
  const h =
    headerWrap?.musicResponsiveHeaderRenderer ??
    headerWrap?.musicEditablePlaylistDetailHeaderRenderer?.header?.musicResponsiveHeaderRenderer ??
    j?.header?.musicDetailHeaderRenderer ??
    {};
  const title = text(h.title);
  const thumb = bestThumb(h);
  const strap = refsFromRuns(h.straplineTextOne?.runs || []);
  const artists = strap.artists;
  const shelf =
    two?.secondaryContents?.sectionListRenderer?.contents?.find((c: any) => c.musicShelfRenderer || c.musicPlaylistShelfRenderer) ?? {};
  const list = shelf.musicShelfRenderer ?? shelf.musicPlaylistShelfRenderer ?? {};
  const ctx: ItemCtx = kind === 'album' ? { thumb, artists, album: { id, name: title } } : {};
  const { tracks } = parseShelfItems(list.contents, ctx);
  return {
    kind,
    id,
    title,
    subtitle: text(h.subtitle),
    secondSubtitle: text(h.secondSubtitle),
    description: text(h.description?.musicDescriptionShelfRenderer?.description),
    thumb,
    artists,
    tracks,
    continuation: continuationOf(list),
    own: !!headerWrap?.musicEditablePlaylistDetailHeaderRenderer || undefined,
  };
}

function continuationOf(list: any): string | undefined {
  return (
    list?.continuations?.[0]?.nextContinuationData?.continuation ??
    list?.contents?.at?.(-1)?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token
  );
}

/** Next page of a long playlist (browse with a continuation token). */
export function parseCollectionContinuation(j: any): { tracks: Track[]; continuation?: string } {
  const items =
    j?.onResponseReceivedActions?.[0]?.appendContinuationItemsAction?.continuationItems ??
    j?.continuationContents?.musicPlaylistShelfContinuation?.contents ??
    [];
  const { tracks } = parseShelfItems(items);
  const last = items.at(-1)?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
  return { tracks, continuation: last ?? j?.continuationContents?.musicPlaylistShelfContinuation?.continuations?.[0]?.nextContinuationData?.continuation };
}

export function parseArtist(j: any, id: string): ArtistPage {
  const h = j?.header?.musicImmersiveHeaderRenderer ?? j?.header?.musicVisualHeaderRenderer ?? {};
  const sections = firstTabSections(j);
  let topSongs: Track[] = [];
  const shelves: Shelf[] = [];
  for (const shelf of parseShelves(sections)) {
    if (!topSongs.length && shelf.tracks.length && !shelf.cards.length) topSongs = shelf.tracks;
    else shelves.push(shelf);
  }
  const radioEp = h.startRadioButton?.buttonRenderer?.navigationEndpoint?.watchPlaylistEndpoint;
  const playEp = h.playButton?.buttonRenderer?.navigationEndpoint?.watchEndpoint;
  return {
    id,
    name: text(h.title),
    thumb: bestThumb(h),
    description: text(h.description),
    audience: text(h.monthlyListenerCount) || text(h.subscriptionButton?.subscribeButtonRenderer?.subscriberCountText),
    topSongs,
    songsId: sections.map((s: any) => s.musicShelfRenderer?.bottomEndpoint?.browseEndpoint?.browseId).find(Boolean),
    shelves,
    radio: radioEp || playEp ? { videoId: playEp?.videoId, playlistId: radioEp?.playlistId ?? playEp?.playlistId } : undefined,
  };
}

function parsePanelVideo(v: any): Track | undefined {
  if (!v?.videoId) return undefined;
  const meta = refsFromRuns(v.longBylineText?.runs ?? v.shortBylineText?.runs ?? []);
  if (!meta.album) {
    // "Artist • Album • Year" without links: second segment is the album.
    const parts = text(v.longBylineText).split(' • ');
    if (parts.length >= 3) meta.album = { name: parts[1] };
  }
  const vType = musicVideoType(v.navigationEndpoint?.watchEndpoint);
  return {
    videoId: v.videoId,
    title: text(v.title),
    artists: meta.artists,
    album: meta.album,
    duration: parseDuration(text(v.lengthText)),
    thumb: bestThumb(v),
    isVideo: isVideoType(vType),
    official: isOfficial(vType) || undefined,
  };
}

/** `next` endpoint → the up-next queue (radio/mix/playlist) and the lyrics browse id. */
export function parseNext(j: any): QueueResult {
  const tabs: any[] =
    j?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs ?? [];
  const panel = tabs[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer
    ?? j?.continuationContents?.playlistPanelContinuation;
  const tracks: Track[] = [];
  for (const it of panel?.contents ?? []) {
    const wrap = it.playlistPanelVideoWrapperRenderer;
    const track = parsePanelVideo(it.playlistPanelVideoRenderer ?? wrap?.primaryRenderer?.playlistPanelVideoRenderer);
    if (!track) continue;
    // Signed in, songs come paired with their music video.
    const other = parsePanelVideo(wrap?.counterpart?.[0]?.counterpartRenderer?.playlistPanelVideoRenderer);
    if (other?.isVideo && !track.isVideo) track.video = other;
    tracks.push(track);
  }
  const lyricsTab = tabs.find((t) => pageType(t.tabRenderer?.endpoint?.browseEndpoint) === 'MUSIC_PAGE_TYPE_TRACK_LYRICS');
  return {
    tracks,
    playlistId: panel?.playlistId,
    lyricsId: lyricsTab?.tabRenderer?.endpoint?.browseEndpoint?.browseId,
    continuation: panel?.continuations?.[0]?.nextRadioContinuationData?.continuation
      ?? panel?.continuations?.[0]?.nextContinuationData?.continuation,
  };
}

export function parseLyrics(j: any): PlainLyrics | undefined {
  const d = j?.contents?.sectionListRenderer?.contents?.[0]?.musicDescriptionShelfRenderer;
  const t = text(d?.description);
  return t ? { text: t, source: text(d?.footer) } : undefined;
}

/** YouTube's timed lyrics. It marks the breaks between lines with a ♪. */
export function parseTimedLyrics(d: any): Lyrics | null {
  const lines: LyricLine[] = [];
  for (const l of d?.timedLyricsData ?? []) {
    const t = Number(l?.cueRange?.startTimeMilliseconds) / 1000;
    const end = Number(l?.cueRange?.endTimeMilliseconds) / 1000;
    if (!Number.isFinite(t)) continue;
    const words = String(l.lyricLine ?? '').replace(/^[♪♫\s]+$/, '').trim();
    lines.push(words && end > t ? { t, end, text: words } : { t, text: words });
  }
  // Without any times they're no better than the plain ones.
  if (!lines.some((l) => l.text && l.t > 0)) return null;
  return { synced: tidyLines(lines), source: String(d.sourceMessage ?? '').replace(/^Source:\s*/, '') || 'YouTube Music' };
}

/** Library browse pages (grids or lists) → cards. */
export function parseLibrary(j: any): Card[] {
  const cards: Card[] = [];
  for (const s of firstTabSections(j)) {
    const items = s.gridRenderer?.items ?? s.musicShelfRenderer?.contents ?? [];
    const { cards: c } = parseShelfItems(items);
    cards.push(...c);
  }
  return cards;
}

/** Listening history: one shelf per day ("Today", "Yesterday"…). */
export const parseHistory = (j: any): Shelf[] => parseShelves(firstTabSections(j)).filter((s) => s.tracks.length);

/** The playlists a song can be added to. */
export function parsePlaylistChoices(j: any): PlaylistChoice[] {
  const out: PlaylistChoice[] = [];
  walk(j, (o) => {
    const p = o.playlistAddToOptionRenderer;
    if (p?.playlistId && !out.some((x) => x.id === p.playlistId))
      out.push({ id: p.playlistId, title: text(p.title), thumb: bestThumb(p), has: p.containsSelectedVideos === 'ALL' });
  });
  return out;
}

/** Account menu → who is signed in. */
export function parseAccount(j: any): Account | undefined {
  const h = j?.actions?.[0]?.openPopupAction?.popup?.multiPageMenuRenderer?.header?.activeAccountHeaderRenderer;
  if (!h) return undefined;
  return {
    name: text(h.accountName),
    detail: text(h.email) || text(h.channelHandle),
    photo: h.accountPhoto?.thumbnails?.at(-1)?.url ?? '',
  };
}
