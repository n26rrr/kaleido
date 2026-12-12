import { describe, expect, it } from 'vitest';
import { dropIndex, extendOrder, makeOrder, nextPos, prevPos } from '../src/lib/player/queue';
import { activeIndex, cleanTitle, parseLrc } from '../src/lib/lyrics';

const seeded = (seed = 42) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('queue order', () => {
  it('is identity when not shuffled', () => {
    expect(makeOrder(4, false)).toEqual([0, 1, 2, 3]);
  });
  it('shuffles as a permutation with the current track first', () => {
    const o = makeOrder(10, true, 6, seeded());
    expect(o[0]).toBe(6);
    expect([...o].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('extends without disturbing what was already played', () => {
    const o = makeOrder(5, true, 2, seeded());
    const e = extendOrder(o, 5, 8, true, 1, seeded(7));
    expect(e.slice(0, 2)).toEqual(o.slice(0, 2));
    expect([...e].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(extendOrder([0, 1], 2, 4, false, 0)).toEqual([0, 1, 2, 3]);
  });
});

describe('taking a song out of the queue', () => {
  it('keeps the rest in the same order', () => {
    const q = ['a', 'b', 'c', 'd'];
    const order = [2, 0, 3, 1]; // c a d b
    const rest = q.filter((_, i) => i !== 0);
    expect(dropIndex(order, 0).map((i) => rest[i])).toEqual(['c', 'd', 'b']);
  });
});

describe('next / previous', () => {
  it('advances, stops at the end, or wraps with repeat all', () => {
    expect(nextPos(0, 3, 'off', false)).toBe(1);
    expect(nextPos(2, 3, 'off', false)).toBeNull();
    expect(nextPos(2, 3, 'all', false)).toBe(0);
  });
  it('repeat one replays on end but Next still moves on', () => {
    expect(nextPos(1, 3, 'one', false)).toBe(1);
    expect(nextPos(1, 3, 'one', true)).toBe(2);
  });
  it('previous restarts after 3 seconds, otherwise goes back', () => {
    expect(prevPos(2, 3, 'off', 10)).toBe('restart');
    expect(prevPos(2, 3, 'off', 1)).toBe(1);
    expect(prevPos(0, 3, 'off', 1)).toBe('restart');
    expect(prevPos(0, 3, 'all', 1)).toBe(2);
  });
});

describe('LRC lyrics', () => {
  const lrc = `[ar:Fleetwood Mac]
[offset:+500]
[00:11.77] Now here you go again
[00:23.18][01:40.00] Well, who am I to keep you down?
[00:30.00]
[00:31.00]
[00:39.63] But listen carefully`;
  const lines = parseLrc(lrc);
  it('parses timestamps, repeated tags and offsets, sorted', () => {
    expect(lines[0]).toEqual({ t: 11.27, text: 'Now here you go again' });
    expect(lines.map((l) => l.text)).toContain('But listen carefully');
    expect(lines.filter((l) => l.text === 'Well, who am I to keep you down?')).toHaveLength(2);
    expect(lines.at(-1)!.t).toBeCloseTo(99.5);
  });
  it('collapses consecutive instrumental gaps', () => {
    expect(lines.filter((l) => l.text === '')).toHaveLength(1);
  });
  it('finds the active line', () => {
    expect(activeIndex(lines, 5)).toBe(-1);
    expect(activeIndex(lines, 12)).toBe(0);
    expect(lines[activeIndex(lines, 45)].text).toBe('But listen carefully');
  });
  it('cleans titles for lookup', () => {
    expect(cleanTitle('Dreams (2004 Remaster)')).toBe('Dreams');
    expect(cleanTitle('Fairytale of New York (feat. Kirsty MacColl)')).toBe('Fairytale of New York');
    expect(cleanTitle('Landslide - Live')).toBe('Landslide');
  });
});
