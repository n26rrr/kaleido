import { describe, expect, it } from 'vitest';
import { placeCard, tourSteps } from '../src/lib/toursteps';

const card = { w: 340, h: 200 };

describe("the guide's card", () => {
  it('sits beside what it explains', () => {
    const win = { w: 1280, h: 800 };
    expect(placeCard(null, 'below', card, win)).toEqual({ x: 470, y: 300 });
    expect(placeCard({ x: 10, y: 70, w: 230, h: 200 }, 'right', card, win)).toEqual({ x: 256, y: 70 });
    expect(placeCard({ x: 370, y: 10, w: 440, h: 42 }, 'below', card, win)).toEqual({ x: 420, y: 68 });
    expect(placeCard({ x: 10, y: 690, w: 1260, h: 100 }, 'above', card, win)).toEqual({ x: 470, y: 474 });
  });
  it('never leaves the window, down to the smallest size', () => {
    const win = { w: 720, h: 500 };
    for (const side of ['right', 'below', 'above'] as const)
      for (const t of [{ x: 0, y: 0, w: 76, h: 40 }, { x: 0, y: 440, w: 76, h: 60 }, { x: 500, y: 420, w: 220, h: 80 }, { x: 0, y: 0, w: 720, h: 500 }]) {
        const p = placeCard(t, side, card, win);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.x + card.w).toBeLessThanOrEqual(win.w);
        expect(p.y + card.h).toBeLessThanOrEqual(win.h);
      }
  });
  it('has the same number of steps signed in or out', () => {
    expect(tourSteps(true).length).toBe(tourSteps(false).length);
  });
});
