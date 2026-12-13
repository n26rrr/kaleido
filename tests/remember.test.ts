import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addHeard, byDay, heardEnough, readHeard, type Heard } from '../src/lib/heard';
import { likesIn, parseCollection, parseHistory, parsePlaylistChoices } from '../src/lib/innertube/parse';
import type { Track } from '../src/lib/innertube/models';
import { moveItem } from '../src/lib/player/queue';
import { readPlace, readQueue, trimQueue, type SavedQueue } from '../src/lib/player/saved';

const fx = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const song = (n: number | string): Track => ({ videoId: `v${n}`, title: `Song ${n}`, artists: [{ name: 'A' }], thumb: '' });
const saved = (n: number, over: Partial<SavedQueue> = {}): SavedQueue => ({
  queue: Array.from({ length: n }, (_, i) => song(i)),
  order: Array.from({ length: n }, (_, i) => i),
  pos: 0, shuffle: false, repeat: 'off', videoMode: false, more: {}, ...over,
});

describe('likes in a response', () => {
  it('reads them from real pages', () => {
    const album = fx('album');
    expect(Object.values(likesIn(album)).length).toBeGreaterThan(5);
    expect(Object.values(likesIn(album)).some(Boolean)).toBe(false); // captured signed out
    const liked = JSON.parse(JSON.stringify(album).replace('"likeStatus":"INDIFFERENT"', '"likeStatus":"LIKE"'));
    expect(Object.values(likesIn(liked)).filter(Boolean).length).toBe(1);
  });
  it('reads menu entries, which offer the opposite', () => {
    const entry = (now: string, then: string, videoId: string) => ({
      toggleMenuServiceItemRenderer: {
        defaultServiceEndpoint: { likeEndpoint: { status: now, target: { videoId } } },
        toggledServiceEndpoint: { likeEndpoint: { status: then, target: { videoId } } },
      },
    });
    expect(likesIn([entry('LIKE', 'INDIFFERENT', 'a'), entry('INDIFFERENT', 'LIKE', 'b'), entry('DISLIKE', 'INDIFFERENT', 'c')])).toEqual({ a: false, b: true });
  });
  it('leaves playlists and albums out', () => {
    expect(likesIn({ likeButtonRenderer: { target: { playlistId: 'PL1' }, likeStatus: 'LIKE' } })).toEqual({});
  });
});

describe('playlists of your own', () => {
  const row = (videoId: string, set?: string) => ({
    musicResponsiveListItemRenderer: {
      flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: videoId }] } } }],
      playlistItemData: { videoId, playlistSetVideoId: set },
    },
  });
  const page = (header: object) => ({
    contents: { twoColumnBrowseResultsRenderer: {
      tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [header] } } } }],
      secondaryContents: { sectionListRenderer: { contents: [{ musicPlaylistShelfRenderer: { contents: [row('a', 'S1'), row('a', 'S2')] } }] } },
    } },
  });
  const header = { musicResponsiveHeaderRenderer: { title: { runs: [{ text: 'Mine' }] } } };
  it('knows which can be changed, and each entry by itself', () => {
    const c = parseCollection(page({ musicEditablePlaylistDetailHeaderRenderer: { header } }), 'VLPL1');
    expect([c.own, c.title, c.tracks.map((t) => t.setVideoId)]).toEqual([true, 'Mine', ['S1', 'S2']]);
    expect(parseCollection(page(header), 'VLPL2').own).toBeUndefined();
  });
  it('lists where a song can go, once each', () => {
    const p = (playlistId: string, containsSelectedVideos: string) => ({ playlistAddToOptionRenderer: { playlistId, title: { runs: [{ text: playlistId }] }, containsSelectedVideos } });
    const r = parsePlaylistChoices({ contents: [{ addToPlaylistRenderer: { playlists: [p('PL1', 'NONE'), p('PL2', 'ALL'), p('PL1', 'NONE')] } }] });
    expect(r.map((c) => [c.id, c.has])).toEqual([['PL1', false], ['PL2', true]]);
  });
  it('reads the history page by day', () => {
    const shelf = (t: string) => ({ musicShelfRenderer: { title: { runs: [{ text: t }] }, contents: [row('a')] } });
    const j = { contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [shelf('Today'), shelf('Yesterday')] } } } }] } } };
    expect(parseHistory(j).map((s) => s.title)).toEqual(['Today', 'Yesterday']);
  });
});

describe('the queue between runs', () => {
  it('comes back as it was', () => {
    const s = saved(5, { order: [3, 1, 0, 4, 2], pos: 2, shuffle: true, repeat: 'all', more: { playlistId: 'PL' } });
    expect(readQueue(JSON.stringify(s))).toEqual(s);
  });
  it('is dropped when it makes no sense', () => {
    for (const bad of [null, 'nonsense', '{}', JSON.stringify(saved(0)), JSON.stringify(saved(3, { order: [0, 1] })), JSON.stringify(saved(3, { order: [0, 1, 1] })), JSON.stringify(saved(3, { pos: 3 })), JSON.stringify(saved(3, { pos: -1 })), JSON.stringify({ ...saved(1), queue: [null] })])
      expect(readQueue(bad)).toBeNull();
  });
  it('keeps the songs around the current one when it is very long', () => {
    const order = Array.from({ length: 300 }, (_, i) => (i * 7) % 300); // shuffled
    const s = saved(300, { order, pos: 150, shuffle: true });
    const t = trimQueue(s, 100, 10);
    const titles = (x: SavedQueue) => x.order.map((i) => x.queue[i].title);
    expect(titles(t)).toEqual(titles(s).slice(140, 240));
    expect(titles(t)[t.pos]).toBe(titles(s)[150]);
    expect(readQueue(JSON.stringify(t))).not.toBeNull();
    expect(titles(trimQueue({ ...s, pos: 299 }, 100, 10)).length).toBe(100);
  });
  it('remembers the place, but not the last moments or another song', () => {
    expect(readPlace('{"id":"a","t":61.5,"d":200}', 'a')).toEqual({ t: 61.5, d: 200 });
    expect(readPlace('{"id":"a","t":197,"d":200}', 'a')).toEqual({ t: 0, d: 200 });
    expect(readPlace('{"id":"b","t":61,"d":200}', 'a')).toEqual({ t: 0, d: 0 });
    expect(readPlace(null, 'a')).toEqual({ t: 0, d: 0 });
  });
  it('moves a song both ways', () => {
    expect(moveItem([0, 1, 2, 3, 4], 1, 3)).toEqual([0, 2, 3, 1, 4]);
    expect(moveItem([0, 1, 2, 3, 4], 4, 1)).toEqual([0, 4, 1, 2, 3]);
  });
});

describe('listening history', () => {
  it('counts 30 seconds, or half of a short song', () => {
    expect([heardEnough(29, 200), heardEnough(30, 200), heardEnough(10, 20), heardEnough(9, 20), heardEnough(30, 0)]).toEqual([false, true, true, false, true]);
  });
  it('puts the newest first and merges repeats', () => {
    let l: Heard[] = [];
    l = addHeard(l, song(1), 1);
    l = addHeard(l, song(2), 2);
    l = addHeard(l, song(2), 3);
    l = addHeard(l, song(1), 4, 2);
    expect(l.map((h) => [h.track.videoId, h.at])).toEqual([['v1', 4], ['v2', 3]]);
  });
  it('groups by day', () => {
    const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
    const l = [at(12, 1), at(11, 23), at(11, 2), at(9, 12)].map((t, i) => ({ at: t, track: song(i) }));
    expect(byDay(l, at(12, 15)).map((d) => [d.title, d.items.length])).toEqual([['Today', 1], ['Yesterday', 2], ['Wednesday, December 9', 1]]);
  });
  it('survives broken storage', () => {
    expect([readHeard('x'), readHeard('{}'), readHeard('[{"at":1}]'), readHeard(null)]).toEqual([[], [], [], []]);
  });
});
