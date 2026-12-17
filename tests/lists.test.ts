import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Track } from '../src/lib/innertube/models';
import { parseSearch } from '../src/lib/innertube/parse';
import { topResultAction } from '../src/lib/topresult';
import { artistToAsk, isSongOf, matchScore, otherTake, playCount, rankSearch, songHints } from '../src/lib/searchrank';
import { arrange, fold } from '../src/lib/tracklist';
import { carryOver, pickVideo } from '../src/lib/video';

const track = (videoId: string, title: string, artist: string, extra: Partial<Track> = {}): Track =>
  ({ videoId, title, artists: [{ name: artist }], thumb: '', ...extra });
const ids = (l: Track[]) => l.map((t) => t.videoId).join('');

describe('top search result', () => {
  const hello = track('hello', 'Hello', 'Oasis');
  const related = [track('fan', 'Oasis - Intro + Hello (Live from Cardiff)', 'Maxi')];
  it('plays the song itself, not the related uploads listed under it', () => {
    const a = topResultAction({ kind: 'song', title: 'Hello', subtitle: 'Song • Oasis', thumb: '', tracks: related, track: hello });
    expect(a).toEqual({ play: 'track', track: hello });
  });
  it("plays an artist's top songs", () => {
    const a = topResultAction({ kind: 'artist', title: 'Oasis', subtitle: 'Artist', thumb: '', browseId: 'UC1', tracks: [hello] });
    expect(a).toEqual({ play: 'list', tracks: [hello] });
  });
  it('opens the way to albums and playlists through the card', () => {
    expect(topResultAction({ kind: 'album', title: 'Morning Glory', subtitle: '', thumb: '', browseId: 'MPRE', tracks: related }).play).toBe('card');
  });
  it('holds for a real response', () => {
    const s = parseSearch(JSON.parse(readFileSync(new URL('./fixtures/search.json', import.meta.url), 'utf8')));
    const top = s.top!;
    const a = topResultAction(top);
    if (top.track) expect(a).toEqual({ play: 'track', track: top.track });
    else expect(a.play).not.toBe('track');
  });
});

describe('search ranking', () => {
  const song = (id: string, title: string, artist: string, plays = '') => track(id, title, artist, { plays });
  const results = (top: Track | undefined, songs: Track[]) => ({
    songs, videos: [], albums: [], artists: [], playlists: [],
    top: top && { kind: 'song' as const, title: top.title, subtitle: '', thumb: '', tracks: [], track: top },
  });
  const hello = song('hello', 'Hello', 'Oasis', '14m plays');
  const live = song('live', "Roll with It (Live at Knebworth, 11 August '96)", 'Oasis', '588k plays');

  it('scores how exactly a song is what was typed', () => {
    expect(matchScore('hello oasis', hello)).toBe(3);
    expect(matchScore('hello', hello)).toBe(2);
    expect(matchScore('hello oasis', song('g', 'Hello', 'Grupo Oasis'))).toBe(1.5);
    expect(matchScore('running up that hill', song('k', 'Running Up That Hill (A Deal With God)', 'Kate Bush'))).toBe(2);
    expect(matchScore('hello oasis', song('x', 'Hello Again', 'Oasis'))).toBe(1);
    expect(matchScore('hello oasis', live)).toBe(0);
  });
  it('never promotes a similarly named artist', () => {
    const r = rankSearch('hello oasis', results(live, []), [song('g', 'Hello', 'Grupo Oasis', '11 plays')]);
    expect(r.top?.track?.videoId).toBe('live');
  });
  it('ignores copycats that use artist and title as their own title', () => {
    const copy = song('c', 'Hello, Oasis', 'Blue Lagoon Jam', '17 plays');
    expect(rankSearch('hello oasis', results(live, []), [copy]).top?.track?.videoId).toBe('live');
    expect(rankSearch('hello oasis', results(live, []), [copy, hello]).top?.track?.videoId).toBe('hello');
  });
  it('prefers the far better known song of the same name', () => {
    const cover = song('yb', 'Thriller (feat. M Huncho)', 'Yxng Bane', '1.7m plays');
    const mj = song('mj', 'Thriller', 'Michael Jackson', '1.2bn plays');
    expect(rankSearch('thriller', results(cover, [cover, mj]), []).top?.track?.videoId).toBe('mj');
    expect(rankSearch('thriller', results(mj, [cover, mj]), []).top?.track?.videoId).toBe('mj');
  });
  it('reads play counts', () => {
    expect([playCount('14m plays'), playCount('3.2bn plays'), playCount('10k plays'), playCount('11 plays'), playCount()]).toEqual([14e6, 3.2e9, 1e4, 11, 0]);
  });
  it('puts Hello by Oasis on top when YouTube put another song there', () => {
    const r = rankSearch('hello oasis', results(live, [song('b', 'Bring It On Down', 'Oasis')]), [song('g', 'Hello', 'Grupo Oasis', '11 plays'), hello]);
    expect(r.top?.track?.videoId).toBe('hello');
    expect(r.songs.map((t) => t.videoId)).toContain('live');
    expect(r.songs.map((t) => t.videoId)).not.toContain('hello');
  });
  it('leaves a top result alone when it already fits, or is an artist', () => {
    const lionel = song('lionel', 'Hello', 'Lionel Richie', '432m plays');
    expect(rankSearch('hello', results(lionel, []), [hello]).top?.track?.videoId).toBe('lionel');
    const artist = { ...results(undefined, []), top: { kind: 'artist' as const, title: 'Africa', subtitle: '', thumb: '', tracks: [] } };
    expect(rankSearch('africa', artist, [song('t', 'Africa', 'Toto')]).top?.kind).toBe('artist');
  });
  const video = (id: string, title: string, artist: string, official = false) => track(id, title, artist, { isVideo: true, official });
  const onTop = (v: Track, songs: Track[] = []) => ({ ...results(v, songs), top: { kind: 'video' as const, title: v.title, subtitle: '', thumb: '', tracks: [], track: v } });
  const jkw = song('jkw', 'Just Keep Watching', 'Tate McRae', '208m plays');
  it('puts the song before its video, official or not', () => {
    for (const v of [video('fan', 'Tate McRae - Just Keep Watching (From F1® The Movie)', 'LatinHype'), video('fan2', 'Just Keep Watching', 'LatinHype'), video('omv', 'Just Keep Watching', 'Tate McRae', true)]) {
      const r = rankSearch('just keep watching', onTop(v), [jkw]);
      expect(r.top?.track?.videoId).toBe('jkw');
      expect(r.top?.kind).toBe('song');
      expect(ids(r.videos)).toBe(v.videoId);
    }
  });
  it('finds the song of the video when it was typed differently', () => {
    const r = rankSearch('tate mcray keep watchin', onTop(video('fan', 'Tate McRae - Just Keep Watching (Lyrics)', 'LatinHype')), [song('no', 'Just Keep Lit', 'ABESH'), song('jkw', 'Just Keep Watching', 'Tate McRae')]);
    expect(r.top?.track?.videoId).toBe('jkw');
    expect(isSongOf(jkw, video('x', 'Just Keep Watching (cover)', 'Someone'))).toBe(false);
  });
  it('leaves the video on top when a video was asked for', () => {
    const v = video('omv', 'Just Keep Watching', 'Tate McRae', true);
    expect(rankSearch('just keep watching official video', onTop(v), [jkw]).top?.track?.videoId).toBe('omv');
  });
  it('prefers the song itself to covers and other takes', () => {
    const metal = song('metal', 'Running Up That Hill (Metal Version)', 'Little V.', '1.7m plays');
    const kate = song('kate', 'Running Up That Hill (A Deal With God)', 'Kate Bush', '975m plays');
    const karaoke = song('kar', 'Running Up That Hill', 'ZZang KARAOKE', '2m plays');
    const r = rankSearch('running up that hill', results(metal, [karaoke]), [kate]);
    expect(r.top?.track?.videoId).toBe('kate');
    expect(ids(r.songs)).toBe('metalkar');
    expect(rankSearch('running up that hill metal version', results(metal, []), [kate]).top?.track?.videoId).toBe('metal');
    expect(otherTake('live forever', song('o', 'Live Forever', 'Oasis'))).toBe(false);
    expect(otherTake('creep', song('l', 'Creep - Live at Reading', 'Radiohead'))).toBe(true);
  });
  it('prefers a hit to an unknown artist of the same name, not to a real one', () => {
    const hit = song('hit', 'Enemy (From the series Arcane)', 'Imagine Dragons', '1.7bn plays');
    const artist = (title: string, subtitle: string) => ({ ...results(undefined, []), top: { kind: 'artist' as const, title, subtitle, thumb: '', tracks: [] } });
    expect(rankSearch('enemy', artist('The Enemy', '1.16k subscribers'), [hit]).top?.kind).toBe('song');
    expect(rankSearch('enemy', artist('The Enemy', '90m monthly audience'), [hit]).top?.kind).toBe('artist');
  });
  it('prefers a hit to the album it is on', () => {
    const album = { ...results(undefined, []), top: { kind: 'album' as const, title: 'Stick Season', subtitle: 'Noah Kahan', thumb: '', tracks: [] } };
    expect(rankSearch('stick season', album, [song('s', 'Stick Season', 'Noah Kahan', '275m plays')]).top?.kind).toBe('song');
    expect(rankSearch('stick season', album, [song('s', 'Stick Season', 'Someone', '275k plays')]).top?.kind).toBe('album');
  });
  it('keeps to the live or karaoke version that was typed', () => {
    const v = video('sing', 'The Killers - Mr. Brightside (Karaoke Version)', 'Sing King');
    const studio = song('st', 'Mr. Brightside', 'The Killers', '1bn plays');
    expect(rankSearch('mr brightside karaoke', onTop(v), [studio]).top?.track?.videoId).toBe('sing');
    expect(rankSearch('mr brightside karaoke', onTop(v), [studio, song('k', 'Mr. Brightside (Karaoke Version)', 'Voice Versa', '184k plays')]).top?.track?.videoId).toBe('k');
  });
  it('asks the artist when every search leaves the song out', () => {
    const ed = { kind: 'artist' as const, title: 'Ed Sheeran', subtitle: '216m monthly audience', thumb: '', browseId: 'UCed' };
    const found = { ...onTop(video('fan', 'Ed Sheeran - Shape of You', 'LatinHype')), artists: [ed] };
    const cover = song('cov', 'Shape of You', 'ItsAMoney', '6.1m plays');
    const own = song('own', 'Shape of You', 'Ed Sheeran', '9.6bn plays');
    expect(artistToAsk('shape of you', found, [cover])?.browseId).toBe('UCed');
    expect(artistToAsk('shape of you', found, [cover, own])).toBeUndefined();
    expect(artistToAsk('ed sheeran', found, [])).toBeUndefined();
    expect(rankSearch('shape of you', found, [cover]).top?.track?.videoId).toBe('fan');
    expect(rankSearch('shape of you', found, [cover, own]).top?.track?.videoId).toBe('own');
  });
  it('puts the artist on top when nothing is, rather than an unknown song', () => {
    const heart = { ...results(undefined, []), artists: [{ kind: 'artist' as const, title: 'Heart', subtitle: '15m monthly audience', thumb: '', browseId: 'UCh' }] };
    expect(rankSearch('heart', heart, [song('b', 'heart', 'brakence', '128k plays')]).top?.kind).toBe('artist');
  });
  it('asks for the song by name when only videos know it', () => {
    const found = { ...onTop(video('kes', 'Hello', 'Kes', true)), videos: [{ ...video('a', 'Adele - Hello (Lyrics)', 'Fan'), plays: '2m views' }, video('b', 'Something else', 'Fan'), video('c', 'HELLO! - a podcast', '6 Jun')] };
    expect(songHints('hello', found, [])).toEqual(['Kes Hello', 'Adele - Hello']);
    expect(songHints('hello', found, [song('ad', 'Hello', 'Adele', '2bn plays')])).toEqual([]);
  });
  it('keeps everything when nothing matches better', () => {
    const r = rankSearch('zzz', results(live, [hello, hello]), []);
    expect(r.top?.track?.videoId).toBe('live');
    expect(r.songs.map((t) => t.videoId)).toEqual(['hello']);
  });
});

describe('playlist sort and search', () => {
  const list = [
    track('a', 'The Zephyr Song', 'Red Hot Chili Peppers', { duration: 232, album: { name: 'By the Way' } }),
    track('b', 'Déjà Vu', 'Beyoncé', { duration: 240, album: { name: "B'Day" } }),
    track('c', 'angel 10', 'The Beatles', { duration: 100 }),
    track('d', 'Angel 2', 'Massive Attack', { album: { name: 'Mezzanine' } }),
  ];
  it('folds accents, case and punctuation', () => {
    expect(fold('Beyoncé – Déjà Vu!')).toBe('beyonce deja vu');
  });
  it('matches every word across title, artist and album', () => {
    expect(ids(arrange(list, 'beyonce deja', { key: 'default', desc: false }))).toBe('b');
    expect(ids(arrange(list, 'mezz angel', { key: 'default', desc: false }))).toBe('d');
    expect(arrange(list, 'nothing', { key: 'default', desc: false })).toEqual([]);
  });
  it('sorts by title with numbers in order and "The" ignored', () => {
    expect(ids(arrange(list, '', { key: 'title', desc: false }))).toBe('dcba');
    expect(ids(arrange(list, '', { key: 'artist', desc: false }))).toBe('cbda');
  });
  it('keeps unknown lengths and albums last both ways', () => {
    expect(ids(arrange(list, '', { key: 'duration', desc: false }))).toBe('cabd');
    expect(ids(arrange(list, '', { key: 'duration', desc: true }))).toBe('bacd');
    expect(ids(arrange(list, '', { key: 'album', desc: true })).at(-1)).toBe('c');
  });
  it('reverses the playlist order without touching the original', () => {
    expect(ids(arrange(list, '', { key: 'default', desc: true }))).toBe('dcba');
    expect(ids(list)).toBe('abcd');
  });
});

describe('finding the music video', () => {
  const v = (id: string, title: string, artist: string, duration: number, official = false) =>
    track(id, title, artist, { duration, isVideo: true, official });
  const creep = track('song', 'Creep', 'Radiohead', { duration: 239 });
  it('prefers the official video by the same artist', () => {
    const found = pickVideo(creep, [
      v('cover', 'Creep (Radiohead cover)', 'Someone', 239),
      v('live', 'Creep (Live at Reading)', 'Radiohead', 250, true),
      v('upload', 'Radiohead - Creep', 'Radiohead', 239),
      v('omv', 'Radiohead - Creep (Official Video)', 'RadioheadVEVO', 237, true),
    ]);
    expect(found?.videoId).toBe('omv');
  });
  it('gives up rather than show something else', () => {
    expect(pickVideo(creep, [v('x', 'Karma Police', 'Radiohead', 264, true), v('y', 'Creep', 'Fan', 239)])).toBeNull();
    expect(pickVideo(creep, [])).toBeNull();
  });
  it('uses the live video only for the live song', () => {
    const live = track('l', 'Creep (Live)', 'Radiohead', { duration: 250 });
    expect(pickVideo(live, [v('omv', 'Creep', 'Radiohead', 239, true), v('lv', 'Creep (Live)', 'Radiohead', 251, true)])?.videoId).toBe('lv');
  });
  it('keeps the place whatever the lengths, without running past the end', () => {
    expect(carryOver(60, 239, 237)).toBe(60);
    expect(carryOver(60, 239, 300)).toBe(60);
    expect(carryOver(60, 244, undefined)).toBe(60);
    // Near the end of a longer video: near the end of the song, not past it.
    expect(carryOver(290, 300, 200)).toBeCloseTo(193.3, 1);
    expect(carryOver(290, undefined, 200)).toBe(0);
  });
});
