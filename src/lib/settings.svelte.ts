// Everything the Settings page controls, saved on this PC.
import type { ListSort } from './tracklist';

export type AccentMode = 'music' | 'theme' | 'custom';
export type VideoQuality = 'auto' | 'hd2160' | 'hd1440' | 'hd1080' | 'hd720' | 'large' | 'small';

export interface Settings {
  theme: string;
  /** Where the app's colours come from. */
  accent: AccentMode;
  customAccent: string;
  /** Moving backgrounds and transitions. */
  motion: boolean;
  /** Play the music video when a song has one. */
  preferVideo: boolean;
  videoQuality: VideoQuality;
  /** Carry on with similar songs when the music runs out. */
  autoplay: boolean;
  speed: number;
  lyricsSize: 's' | 'm' | 'l';
  /** Fill lyrics word by word instead of line by line. */
  lyricsKaraoke: boolean;
  closeToTray: boolean;
  /** Side menu shown as icons only. */
  sidebarCollapsed: boolean;
  /** Sort order chosen for each playlist. */
  sorts: Record<string, ListSort>;
}

const KEY = 'kaleido.settings';

export const DEFAULTS: Settings = {
  theme: 'kaleido',
  accent: 'music',
  customAccent: '#8b5cff',
  motion: true,
  preferVideo: false,
  videoQuality: 'auto',
  autoplay: true,
  speed: 1,
  lyricsSize: 'm',
  lyricsKaraoke: true,
  closeToTray: true,
  sidebarCollapsed: false,
  sorts: {},
};

/** Saved values over the defaults; anything of the wrong type is ignored. */
export function mergeSettings(saved: unknown): Settings {
  const out: Record<string, unknown> = { ...DEFAULTS, sorts: {} };
  if (saved && typeof saved === 'object') {
    for (const [k, v] of Object.entries(saved)) {
      if (k in DEFAULTS && v !== null && typeof v === typeof DEFAULTS[k as keyof Settings]) out[k] = v;
    }
  }
  return out as unknown as Settings;
}

function read(): Settings {
  try {
    return mergeSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return mergeSettings({});
  }
}

export const settings = $state<Settings>(read());

$effect.root(() => {
  $effect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings));
  });
});
