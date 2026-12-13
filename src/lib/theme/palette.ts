// Vivid colour extraction from artwork, for the art-driven bold look.
export type RGB = [number, number, number];

export interface Palette {
  /** Most vivid colour, boosted for use as the app accent. */
  accent: RGB;
  /** Two more distinct vivid colours. */
  second: RGB;
  third: RGB;
  /** Deep colour for backgrounds. */
  deep: RGB;
}

/** Kaleido's own colours: the accent and the deep shade of it behind everything. */
export const DEFAULT_PALETTE: Palette = {
  accent: [185, 167, 255],
  second: [142, 120, 235],
  third: [92, 76, 160],
  deep: [23, 17, 44],
};

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/** Below this a colour has no real hue: black-and-white covers stay grey instead of turning red. */
const GREY = 0.08;

/** Push a colour toward a bold, readable accent. */
function vivid(c: RGB, minS = 0.6, l = 0.6): RGB {
  const [h, s] = rgbToHsl(c);
  if (s < GREY) return hslToRgb(h, s, 0.72);
  return hslToRgb(h, Math.max(minS, Math.min(1, s * 1.25)), l);
}

const hueDist = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

const cache = new Map<string, Promise<Palette>>();

export function extractPalette(url: string): Promise<Palette> {
  if (!url) return Promise.resolve(DEFAULT_PALETTE);
  let p = cache.get(url);
  if (!p) {
    p = compute(url).catch(() => DEFAULT_PALETTE);
    cache.set(url, p);
  }
  return p;
}

async function compute(url: string): Promise<Palette> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const size = 48;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // Bucket by hue/sat/lightness and score by population × saturation.
  const buckets = new Map<string, { sum: RGB; n: number; h: number; s: number; l: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const c: RGB = [data[i], data[i + 1], data[i + 2]];
    const [h, s, l] = rgbToHsl(c);
    if (l < 0.08 || l > 0.95) continue;
    const key = `${Math.round(h / 20)}|${Math.round(s * 3)}|${Math.round(l * 4)}`;
    const b = buckets.get(key) ?? { sum: [0, 0, 0] as RGB, n: 0, h, s, l };
    b.sum[0] += c[0]; b.sum[1] += c[1]; b.sum[2] += c[2]; b.n++;
    buckets.set(key, b);
  }
  const ranked = [...buckets.values()]
    .map((b) => {
      const avg: RGB = [b.sum[0] / b.n, b.sum[1] / b.n, b.sum[2] / b.n].map(Math.round) as RGB;
      const [h, s, l] = rgbToHsl(avg);
      return { avg, h, s, l, score: b.n * (0.25 + s) * (1 - Math.abs(l - 0.5)) };
    })
    .sort((a, b) => b.score - a.score);
  if (!ranked.length) return DEFAULT_PALETTE;

  // Pick up to three colours with clearly different hues.
  const picks: typeof ranked = [];
  for (const c of ranked) {
    if (picks.every((p) => hueDist(p.h, c.h) > 35 || Math.abs(p.l - c.l) > 0.35)) picks.push(c);
    if (picks.length === 3) break;
  }
  while (picks.length < 3) {
    const base = picks[0];
    picks.push({ ...base, h: (base.h + 40 * picks.length) % 360, avg: hslToRgb((base.h + 40 * picks.length) % 360, Math.max(0.5, base.s), 0.55) });
  }
  const accent = vivid(picks[0].avg);
  const second = vivid(picks[1].avg, 0.55, 0.55);
  const third = vivid(picks[2].avg, 0.5, 0.5);
  const deep = hslToRgb(picks[0].h, picks[0].s < GREY ? picks[0].s : Math.min(0.6, picks[0].s + 0.2), 0.12);
  return { accent, second, third, deep };
}

export const css = (c: RGB) => `rgb(${c[0]} ${c[1]} ${c[2]})`;

/** Readable text colour on top of c. */
export function inkOn(c: RGB): string {
  const lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  return lum > 0.62 ? '#0b0b12' : '#ffffff';
}

/** Set the accent variables for the app, or for one part of it (animated via @property in tokens.css). */
export function applyAccent(p: Palette, el: HTMLElement = document.documentElement) {
  const s = el.style;
  s.setProperty('--accent', css(p.accent));
  s.setProperty('--accent-2', css(p.second));
  s.setProperty('--accent-3', css(p.third));
  s.setProperty('--accent-deep', css(p.deep));
  s.setProperty('--accent-ink', inkOn(p.accent));
}

/** A full palette around one colour the user picked. */
export function paletteFromHex(hex: string): Palette {
  const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0xb9a7ff;
  const accent: RGB = [n >> 16, (n >> 8) & 255, n & 255];
  const [h, s, l] = rgbToHsl(accent);
  const mid = Math.min(0.65, Math.max(0.45, l));
  const second = hslToRgb((h + 40) % 360, Math.min(0.9, s), mid);
  const third = hslToRgb((h + 320) % 360, Math.min(0.9, s), mid);
  const deep = hslToRgb(h, Math.min(0.6, s), 0.12);
  return { accent, second, third, deep };
}
