import { describe, expect, it } from 'vitest';
import { voiceShift, type VoiceSample } from '../src/lib/voicesync';

// A made-up song: a line every 4 s from 10 s; the voice comes in `late` seconds after
// each line's time and sings for 2.5 s, over a steady band with a little noise.
function song(late: number, lines = 14): { starts: number[]; samples: VoiceSample[] } {
  const starts = Array.from({ length: lines }, (_, i) => 10 + i * 4);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.02;
  const samples: VoiceSample[] = [];
  for (let t = 5; t < 10 + lines * 4 + 3; t += 0.05) {
    const singing = starts.some((s) => t >= s + late && t < s + late + 2.5);
    samples.push([Math.round(t * 1000) / 1000, Math.max(0, 0.03 + (singing ? 0.08 : 0) + noise())]);
  }
  return { starts, samples };
}

describe('lining lyrics up with the singing', () => {
  it('finds how late the singing comes', () => {
    const s = song(0.4);
    expect(voiceShift(s.starts, s.samples)).toBeCloseTo(0.4, 1);
  });
  it('finds it early too', () => {
    const s = song(-0.3);
    expect(voiceShift(s.starts, s.samples)).toBeCloseTo(-0.3, 1);
  });
  it('says nothing until enough lines have been heard', () => {
    const s = song(0.4, 5);
    expect(voiceShift(s.starts, s.samples)).toBeNull();
  });
  it('says nothing when the voice never follows the lines', () => {
    const s = song(0.4);
    const flat = s.samples.map(([t]): VoiceSample => [t, 0.05]);
    expect(voiceShift(s.starts, flat)).toBeNull();
  });
});
