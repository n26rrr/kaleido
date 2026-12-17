// Lining the lyrics up with the singing. Lyric times come from YouTube or LRCLIB and are
// often a few tenths of a second off the recording that's actually playing (another
// master, another edit). While a song plays, the engine page measures how loud the
// voice is (the middle of the stereo picture, in the voice's range, minus the sides),
// and here the line starts are slid back and forth to find where the voice comes in.

/** One measurement: song time (s) and how much voice there is. */
export type VoiceSample = [t: number, voice: number];

/** Furthest the lyrics are moved either way (s), and the step tried. */
const RANGE = 1.5;
const STEP = 0.05;
/** Line starts that have to have been heard before a guess is trusted. */
const MIN_LINES = 8;
/** How far the best shift must stand out from the rest (standard deviations). */
const MIN_STANDOUT = 2.2;

/** Voice per 50 ms step, for quick lookups. */
function grid(samples: VoiceSample[]): { at: (t: number) => number; from: number; to: number } {
  const sum = new Map<number, [number, number]>();
  for (const [t, v] of samples) {
    const k = Math.round(t * 20);
    const s = sum.get(k) ?? [0, 0];
    s[0] += v;
    s[1]++;
    sum.set(k, s);
  }
  const keys = [...sum.keys()];
  const at = (t: number) => {
    const k = Math.round(t * 20);
    for (let d = 0; d < 3; d++) {
      const s = sum.get(k + d) ?? sum.get(k - d);
      if (s) return s[0] / s[1];
    }
    return NaN;
  };
  return { at, from: Math.min(...keys) / 20, to: Math.max(...keys) / 20 };
}

/**
 * How many seconds later than their times the lines are actually sung, or null when the
 * recording doesn't say clearly. `starts`: when each line with words begins.
 */
export function voiceShift(starts: number[], samples: VoiceSample[]): number | null {
  if (samples.length < 100) return null;
  const g = grid(samples);
  const mean = (a: number, b: number) => {
    let s = 0, n = 0;
    for (let t = a; t < b; t += 0.05) {
      const v = g.at(t);
      if (!Number.isNaN(v)) { s += v; n++; }
    }
    return n ? s / n : NaN;
  };
  // The voice coming in: louder just after a line starts than just before.
  const rise = (t: number) => mean(t, t + 0.4) - mean(t - 0.4, t);
  const heard = starts.filter((t) => t - RANGE - 0.5 > g.from && t + RANGE + 0.5 < g.to);
  if (heard.length < MIN_LINES) return null;
  const scores: [number, number][] = [];
  for (let d = -RANGE; d <= RANGE + 1e-9; d += STEP) {
    let s = 0, n = 0;
    for (const t of heard) {
      const r = rise(t + d);
      if (!Number.isNaN(r)) { s += r; n++; }
    }
    scores.push([Math.round(d * 100) / 100, n ? s / n : 0]);
  }
  const vals = scores.map((x) => x[1]);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - avg) ** 2, 0) / vals.length);
  const [best, top] = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (!(sd > 0) || top <= 0 || (top - avg) / sd < MIN_STANDOUT) return null;
  if (Math.abs(best) >= RANGE - 1e-9) return null; // at the edge: probably further off than we look
  return best;
}
