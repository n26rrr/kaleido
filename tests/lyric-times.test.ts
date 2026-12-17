import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTimedLyrics } from '../src/lib/innertube/parse';
import { breakProgress, fetchLyrics, parseLrc, singingAt, singingTimes, type LyricLine } from '../src/lib/lyrics';

const cue = (from: number, to: number, lyricLine: string) => ({
  lyricLine, cueRange: { startTimeMilliseconds: String(from), endTimeMilliseconds: String(to) },
});

describe("YouTube's timed lyrics", () => {
  it('keeps when each line starts and stops, and only the real breaks', () => {
    const l = parseTimedLyrics({
      sourceMessage: 'Source: LyricFind',
      timedLyricsData: [cue(0, 10000, '♪'), cue(10000, 12000, 'First words'), cue(12000, 13000, '♪'), cue(13000, 15000, 'Second'), cue(15000, 25000, '♪'), cue(25000, 27000, 'Third')],
    })!;
    expect(l.source).toBe('LyricFind');
    expect(l.synced).toEqual([
      { t: 10, end: 12, text: 'First words' },
      { t: 13, end: 15, text: 'Second' },
      { t: 15, text: '' },
      { t: 25, end: 27, text: 'Third' },
    ]);
  });

  it('is nothing without times', () => {
    expect(parseTimedLyrics(null)).toBeNull();
    expect(parseTimedLyrics({ timedLyricsData: [{ lyricLine: 'Hello' }, cue(0, 0, 'World')] })).toBeNull();
  });
});

describe('following the singer', () => {
  it('stops a line where the singing stops', () => {
    const lines = parseLrc('[00:10.00]Ten letters\n[00:12.00]\n[00:30.00]And on we go');
    const times = singingTimes(lines);
    expect(times[0]).toBeCloseTo(2);
    expect(singingAt(lines, times, 12)).toEqual({ active: 1, progress: expect.any(Number) });
    expect(singingAt(lines, times, 11).progress).toBeCloseTo(0.5);
  });

  it("doesn't drag a short line out until the next one", () => {
    const lines: LyricLine[] = [0, 2, 4, 6, 8].map((t) => ({ t, text: 'twenty letters in here' }));
    lines.push({ t: 10, text: 'short one' }, { t: 20, text: 'twenty letters in here' });
    expect(singingTimes(lines)[5]).toBeLessThan(2);
    expect(singingTimes(lines)[0]).toBeGreaterThan(1.5);
  });

  it("doesn't light words before they're sung", () => {
    const lines: LyricLine[] = [{ t: 10, text: 'hello there' }];
    expect(singingAt(lines, [2], 9.5)).toEqual({ active: -1, progress: 0 });
    expect(singingAt(lines, [2], 9.95)).toEqual({ active: 0, progress: 0 });
  });
});

describe('LRCLIB', () => {
  const answer = (exact: unknown, search: unknown[]) =>
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u.includes('/get?') ? { ok: !!exact, json: async () => exact } : { ok: true, json: async () => search })));
  afterEach(() => vi.unstubAllGlobals());
  const q = { title: 'Song', artist: 'Someone', duration: 200 };

  it('takes the times of the version with the nearest length', async () => {
    answer(null, [{ syncedLyrics: '[00:05.00]far', duration: 202 }, { syncedLyrics: '[00:06.00]near', duration: 200 }]);
    expect((await fetchLyrics(q))!.synced![0].text).toBe('near');
  });

  it('only takes the words of another version', async () => {
    answer(null, [{ syncedLyrics: '[00:05.00]words', plainLyrics: 'words', duration: 204 }]);
    expect(await fetchLyrics(q)).toEqual({ plain: 'words', source: 'LRCLIB' });
  });
});

describe('instrumental breaks', () => {
  const lines: LyricLine[] = [
    { t: 10, text: 'first words' },
    { t: 14, text: '' },
    { t: 30, text: 'back again' },
  ];
  it('fills from the intro to the first words, done as they light up', () => {
    expect(breakProgress(lines, -1, 0)).toBe(0);
    expect(breakProgress(lines, -1, 9.88)).toBeCloseTo(1);
    expect(breakProgress(lines, -1, 4.94)).toBeCloseTo(0.5);
  });
  it('fills through a break to the next line', () => {
    expect(breakProgress(lines, 1, 14)).toBe(0);
    expect(breakProgress(lines, 1, 21.94)).toBeCloseTo(0.5);
    expect(breakProgress(lines, 1, 40)).toBe(1);
  });
});
