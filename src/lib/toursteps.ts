// The guide a first install opens with: what it points at, and where its card goes.

export interface Box { x: number; y: number; w: number; h: number }
export type Side = 'right' | 'below' | 'above';

export interface Step {
  title: string;
  text: string;
  /** What to light up: the first of these that is on screen. None: the card sits in the middle. */
  at: string[];
  side: Side;
}

export function tourSteps(loggedIn: boolean): Step[] {
  return [
    { title: 'Welcome to Kaleido', text: "Here's where everything is. It takes about half a minute.", at: [], side: 'below' },
    { title: 'Find anything', text: 'Search for songs, albums, artists and playlists. Ctrl+K brings you here from anywhere.', at: ['.topbar .search'], side: 'below' },
    { title: 'Get around', text: 'Home has picks for you, Library keeps your playlists, albums and artists, and History remembers what you played. The button on top shows or hides their names.', at: ['.sidebar nav'], side: 'right' },
    loggedIn
      ? { title: 'Your playlists', text: 'They live here. The + makes a new one, and right-clicking a song adds it to one.', at: ['.sidebar .section'], side: 'right' }
      : { title: 'Bring your own music', text: 'Sign in with Google for your own mixes, playlists and likes. You can also just listen without an account.', at: ['.sidebar .card-wide', '.sidebar .signin-mini'], side: 'right' },
    { title: "What's playing", text: 'Once you pick a song, it shows up down here with its controls. Click its cover to open it up big.', at: ['.bar'], side: 'above' },
    { title: 'Lyrics, queue and more', text: 'From left to right: lyrics, what plays next, playing on a speaker or TV, the mini player that stays on top of your other apps, and the volume.', at: ['.bar .right'], side: 'above' },
    { title: 'Set it up your way', text: 'Themes, colours and shortcuts are in Settings, and so is this guide. Right-click almost anything to see what it can do. Need a hand? Join our Discord, also in Settings.', at: ['.sidebar .foot .item'], side: 'right' },
  ];
}

const GAP = 16;
const EDGE = 16;

/** Top left corner for the card: on its side of the target, always fully inside the window. */
export function placeCard(target: Box | null, side: Side, card: { w: number; h: number }, win: { w: number; h: number }): { x: number; y: number } {
  const fit = (v: number, size: number, room: number) => Math.max(EDGE, Math.min(v, room - size - EDGE));
  let x = (win.w - card.w) / 2;
  let y = (win.h - card.h) / 2;
  if (target) {
    x = side === 'right' ? target.x + target.w + GAP : target.x + (target.w - card.w) / 2;
    y = side === 'right' ? target.y + (target.h - card.h) / 2 : side === 'below' ? target.y + target.h + GAP : target.y - card.h - GAP;
  }
  return { x: Math.round(fit(x, card.w, win.w)), y: Math.round(fit(y, card.h, win.h)) };
}
