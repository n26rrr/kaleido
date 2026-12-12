// The built-in themes. Surfaces, fonts and backdrops are in src/styles/themes.css
// under :root[data-theme='<id>']; the colours used while nothing is playing (or all
// the time, when the accent comes from the theme) are here.
import type { AccentMode } from '../settings.svelte';
import { DEFAULT_PALETTE, type Palette, type RGB } from './palette';

export interface Theme {
  id: string;
  name: string;
  blurb: string;
  light?: boolean;
  palette: Palette;
  /** Picked together with the theme (unless you use a colour of your own). */
  accent: Exclude<AccentMode, 'custom'>;
  /** Background and text of the preview tile. */
  preview: { bg: string; text: string; font?: string };
}

const palette = (accent: RGB, second: RGB, third: RGB, deep: RGB): Palette => ({
  accent, second, third, deep, fluid: [accent, second, third, deep],
});

export const THEMES: Theme[] = [
  {
    id: 'kaleido', name: 'Kaleido', blurb: 'Takes its colours from the album art', accent: 'music',
    palette: DEFAULT_PALETTE,
    preview: { bg: '#0a0910', text: '#f6f5fb' },
  },
  {
    id: 'midnight', name: 'Midnight', blurb: 'True black, easy on OLED screens', accent: 'music',
    palette: palette([122, 162, 255], [150, 120, 255], [90, 210, 255], [8, 10, 20]),
    preview: { bg: '#000000', text: '#eef1f8' },
  },
  {
    id: 'synthwave', name: 'Synthwave', blurb: 'Neon grid, 1986 forever', accent: 'theme',
    palette: palette([255, 62, 165], [255, 154, 60], [54, 224, 255], [34, 8, 62]),
    preview: { bg: 'linear-gradient(180deg, #170a35 20%, #4a1260 75%, #8a1c68)', text: '#ffe9fb' },
  },
  {
    id: 'vinyl', name: 'Vinyl', blurb: 'Warm wood and worn record sleeves', accent: 'theme',
    palette: palette([226, 138, 66], [196, 74, 52], [222, 184, 112], [44, 22, 12]),
    preview: { bg: 'repeating-radial-gradient(circle at 100% 100%, #1d1410 0 3px, #251a13 3px 5px)', text: '#f6e8d3', font: "'Sitka Heading', Georgia, serif" },
  },
  {
    id: 'terminal', name: 'Terminal', blurb: 'Green phosphor and sharp corners', accent: 'theme',
    palette: palette([74, 246, 120], [30, 190, 110], [180, 255, 120], [4, 26, 12]),
    preview: { bg: 'repeating-linear-gradient(180deg, #050a06 0 2px, #08110a 2px 4px)', text: '#b9f7c8', font: "'Cascadia Mono', Consolas, monospace" },
  },
  {
    id: 'aurora', name: 'Aurora', blurb: 'Northern lights over a cold sky', accent: 'theme',
    palette: palette([64, 224, 178], [96, 148, 255], [176, 122, 255], [6, 28, 42]),
    preview: { bg: 'linear-gradient(160deg, #06131f 30%, #0d4a4d 65%, #2d2a6b)', text: '#e8fbf7' },
  },
  {
    id: 'daylight', name: 'Daylight', blurb: 'Bright paper, colourful ink', accent: 'music', light: true,
    palette: palette([112, 72, 232], [240, 82, 122], [18, 168, 148], [38, 24, 70]),
    preview: { bg: '#f6f3ee', text: '#1b1823' },
  },
];

export const themeById = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
