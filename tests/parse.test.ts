import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  parseArtist, parseCollection, parseDuration, parseHome, parseLyrics, parseNext, parseSearch, sized,
} from '../src/lib/innertube/parse';

// Real responses captured from music.youtube.com (signed out) during the feasibility spike.
const fx = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

describe('helpers', () => {
  it('parses durations', () => {
    expect(parseDuration('4:18')).toBe(258);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('233m plays')).toBeUndefined();
  });
  it('resizes Google image urls', () => {
    expect(sized('https://lh3.googleusercontent.com/abc=w120-h120-l90-rj', 544)).toBe('https://lh3.googleusercontent.com/abc=w544-h544-l90-rj');
    expect(sized('https://yt3.ggpht.com/abc=s88-c-k', 300)).toBe('https://yt3.ggpht.com/abc=s300');
    expect(sized('https://i.ytimg.com/vi/x/hq.jpg', 300)).toBe('https://i.ytimg.com/vi/x/hq.jpg');
  });
});

describe('home', () => {
  const home = parseHome(fx('home'));
  it('has titled shelves of cards', () => {
    expect(home.shelves.length).toBeGreaterThanOrEqual(2);
    expect(home.shelves[0].title).toBe('Celebrating Hanukkah');
    const card = home.shelves[0].cards[0];
    expect(card.title).toBe('Jewish Music Classics');
    expect(card.kind).toBe('playlist');
    expect(card.browseId).toMatch(/^VL/);
    expect(card.thumb).toMatch(/^https:/);
  });
  it('exposes the continuation token for more shelves', () => {
    expect(home.continuation).toBeTruthy();
  });
});

describe('search', () => {
  const s = parseSearch(fx('search'));
  it('finds the top result artist with its top songs', () => {
    expect(s.top?.title).toBe('Fleetwood Mac');
    expect(s.top?.kind).toBe('artist');
    expect(s.top?.browseId).toBe('UCCzULu3prrEaPvM2ZtkJlYQ');
    expect(s.top?.tracks[0].title).toBe('Dreams (2004 Remaster)');
  });
  it('groups songs, videos, albums, artists and playlists', () => {
    expect(s.songs.map((t) => t.title)).toContain('Go Your Own Way (2004 Remaster)');
    expect(s.songs.every((t) => !t.isVideo && t.videoId)).toBe(true);
    expect(s.songs[0].artists[0].name).toBe('Fleetwood Mac');
    expect(s.videos.length).toBeGreaterThan(0);
    expect(s.albums.map((a) => a.title)).toContain('Rumours');
    expect(s.artists.map((a) => a.title)).toContain('Stevie Nicks');
    expect(s.playlists.map((p) => p.title)).toContain('Presenting Fleetwood Mac');
  });
});

describe('album', () => {
  const a = parseCollection(fx('album'), 'MPREb_1SbgcDGdrT4');
  it('reads the header', () => {
    expect(a.kind).toBe('album');
    expect(a.title).toBe('Rumours');
    expect(a.subtitle).toBe('Album • 1977');
    expect(a.secondSubtitle).toBe('11 songs • 40 minutes');
    expect(a.artists[0].name).toBe('Fleetwood Mac');
    expect(a.description).toMatch(/^Rumours is the eleventh studio album/);
  });
  it('reads every track with the album artwork and artist', () => {
    expect(a.tracks).toHaveLength(11);
    const t = a.tracks[0];
    expect(t.title).toBe('Second Hand News (2004 Remaster)');
    expect(t.videoId).toBe('SLlYUlS_Awo');
    expect(t.duration).toBe(177);
    expect(t.thumb).toBe(a.thumb);
    expect(t.artists[0].name).toBe('Fleetwood Mac');
    expect(t.album?.name).toBe('Rumours');
  });
});

describe('playlist (signed out)', () => {
  it('returns an empty collection instead of throwing', () => {
    const p = parseCollection(fx('playlist'), 'VLRDCLAK5uy_lDcIbVKuJ8skb2ShoPPHFmX5BLJCaBCOc');
    expect(p.kind).toBe('playlist');
    expect(p.tracks).toEqual([]);
  });
});

describe('artist', () => {
  const a = parseArtist(fx('artist'), 'UCCzULu3prrEaPvM2ZtkJlYQ');
  it('reads the immersive header', () => {
    expect(a.name).toBe('Fleetwood Mac');
    expect(a.audience).toBe('33.3m monthly audience');
    expect(a.description).toMatch(/^Fleetwood Mac were/);
    expect(a.thumb).toMatch(/^https:/);
    expect(a.radio?.playlistId).toBeTruthy();
  });
  it('splits top songs from the carousels', () => {
    expect(a.topSongs).toHaveLength(5);
    expect(a.topSongs[0].title).toBe('Dreams (2004 Remaster)');
    expect(a.topSongs[0].album?.name).toBe('Rumours');
    const titles = a.shelves.map((s) => s.title);
    expect(titles).toContain('Albums');
    expect(titles).toContain('Fans might also like');
    const albums = a.shelves.find((s) => s.title === 'Albums')!;
    expect(albums.cards[0].kind).toBe('album');
    const videos = a.shelves.find((s) => s.title === 'Videos')!;
    expect(videos.cards[0].track?.videoId).toBeTruthy();
    const fans = a.shelves.find((s) => s.title === 'Fans might also like')!;
    expect(fans.cards[0].kind).toBe('artist');
  });
});

describe('next / queue', () => {
  const q = parseNext(fx('next'));
  it('reads the radio queue', () => {
    expect(q.tracks).toHaveLength(50);
    expect(q.tracks[0]).toMatchObject({ videoId: 'swJOIjjW69U', title: 'Dreams (2004 Remaster)', duration: 258 });
    expect(q.tracks[0].artists[0].name).toBe('Fleetwood Mac');
    expect(q.tracks[0].album?.name).toBe('Rumours');
    expect(q.playlistId).toBe('RDAMVMswJOIjjW69U');
    expect(q.continuation).toBeTruthy();
  });
  it('finds the lyrics tab', () => {
    expect(q.lyricsId).toBe('MPLYt_1SbgcDGdrT4-2');
  });
});

describe('lyrics', () => {
  it('reads plain lyrics and their source', () => {
    const l = parseLyrics(fx('lyrics'));
    expect(l?.text).toMatch(/^Now here you go again/);
    expect(l?.source).toBe('Source: LyricFind');
  });
});
