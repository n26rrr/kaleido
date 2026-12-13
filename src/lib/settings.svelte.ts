// Everything the Settings page controls, saved on this PC.
import type { ListSort } from './tracklist';

export type AccentMode = 'music' | 'theme' | 'custom';
export type VideoQuality = 'auto' | 'hd2160' | 'hd1440' | 'hd1080' | 'hd720' | 'large' | 'small';

export interface Settings {
  theme: string;
  /** Where the app's colours come from. */
  accent: AccentMode;
  customAccent: string;
  /** Transitions and the rolling progress bar. */
  motion: boolean;
  /** Play the music video when a song has one. */
  preferVideo: boolean;
  videoQuality: VideoQuality;
  /** Carry on with similar songs when the music runs out. */
  autoplay: boolean;
  speed: number;
  /** Songs start without YouTube's ads. Off until someone has read the warning and agreed. */
  adBlocker: boolean;
  lyricsSize: 's' | 'm' | 'l';
  /** Fill lyrics word by word instead of line by line. */
  lyricsKaraoke: boolean;
  /** The mini player shows the line being sung. */
  miniLyrics: boolean;
  closeToTray: boolean;
  /** Show what's playing as your Discord status. */
  discord: boolean;
  /** Side menu shown as icons only. */
  sidebarCollapsed: boolean;
  /** The guide for new people was finished or skipped. */
  tourDone: boolean;
  /** Sort order chosen for each playlist. */
  sorts: Record<string, ListSort>;
  /** Which set of default looks these settings have been moved to. */
  looks: number;
}

const KEY = 'kaleido.settings';

export const DEFAULTS: Settings = {
  theme: 'kaleido',
  accent: 'theme',
  customAccent: '#b9a7ff',
  motion: true,
  preferVideo: false,
  videoQuality: 'auto',
  autoplay: true,
  speed: 1,
  adBlocker: false,
  lyricsSize: 'm',
  lyricsKaraoke: true,
  miniLyrics: true,
  closeToTray: true,
  discord: false,
  sidebarCollapsed: true,
  tourDone: false,
  sorts: {},
  looks: 2,
};

/** Saved values over the defaults; anything of the wrong type is ignored. */
export function mergeSettings(saved: unknown): Settings {
  const out: Record<string, unknown> = { ...DEFAULTS, sorts: {} };
  if (saved && typeof saved === 'object') {
    for (const [k, v] of Object.entries(saved)) {
      if (k in DEFAULTS && v !== null && typeof v === typeof DEFAULTS[k as keyof Settings]) out[k] = v;
    }
  }
  // Settings from before the guide existed: this person knows their way around.
  if (saved && typeof saved === 'object' && Object.keys(saved).length && !('tourDone' in saved)) out.tourDone = true;
  // Settings from before the Material look: move to it once. Whatever is picked after that stays.
  if (saved && typeof saved === 'object' && !('looks' in saved)) {
    const old = ['kaleido', 'midnight', 'daylight'].includes(String(out.theme));
    if (out.theme === 'midnight') out.theme = 'kaleido';
    if (old && out.accent === 'music') out.accent = 'theme';
    out.sidebarCollapsed = true;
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
