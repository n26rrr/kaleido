// What the Play button on the top search result does.
import type { SearchResults, Track } from './innertube/models';

type Top = NonNullable<SearchResults['top']>;

/**
 * `top.tracks` are the songs YouTube lists *under* the top result. For an artist
 * those are their top songs, so Play starts them. For a song or video they're merely
 * related (live versions, fan uploads), so Play must start the result itself.
 */
export function topResultAction(top: Top): { play: 'track'; track: Track } | { play: 'list'; tracks: Track[] } | { play: 'card' } {
  if (top.track) return { play: 'track', track: top.track };
  if (top.kind === 'artist' && top.tracks.length) return { play: 'list', tracks: top.tracks };
  return { play: 'card' };
}
