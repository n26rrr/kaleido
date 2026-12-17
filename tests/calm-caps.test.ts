import { describe, expect, it } from 'vitest';
import { calmCaps } from '../src/lib/util';

describe('headings without the shouting', () => {
  it('calms headings in capitals', () => {
    expect(calmCaps('THE BIGGEST TRACKS FROM YOUR FAVOURITE ERAS')).toBe('The Biggest Tracks from Your Favourite Eras');
    expect(calmCaps('SIMILAR TO')).toBe('Similar to');
    expect(calmCaps("'80S POP")).toBe("'80s Pop");
  });
  it('leaves everything else alone', () => {
    for (const t of ['Song mixes', 'SZA', 'R&B', '2026', 'Hits by decade', '']) expect(calmCaps(t)).toBe(t);
  });
});
