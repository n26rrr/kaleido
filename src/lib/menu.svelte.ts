// Kaleido's right-click menu: what's in it for a song, a card, a text box or empty space.
import {
  ArrowLeft, ArrowRight, ClipboardPaste, Copy, Disc3, ExternalLink, Heart, HeartOff, Link, ListEnd, ListMusic, ListPlus, ListX, PanelLeftClose,
  PanelLeftOpen, Pause, PictureInPicture2, Play, Plus, Radio, RefreshCw, Scissors, Settings, SkipBack, SkipForward, TextSelect, Trash2, User,
} from '@lucide/svelte';
import { openDialog } from './dialog.svelte';
import { engine } from './engine.svelte';
import type { Card, Track } from './innertube/models';
import { isLiked, toggleLike } from './likes.svelte';
import { openMini } from './mini.svelte';
import { nav, openArtist, openCard, quickPlay } from './nav.svelte';
import { player } from './player/player.svelte';
import { settings } from './settings.svelte';
import { toast } from './toast.svelte';
import { ui } from './ui.svelte';

export interface MenuItem {
  label: string;
  icon: typeof Play;
  run: () => unknown;
  keys?: string;
  disabled?: boolean;
}
/** Groups are separated by a line; empty ones are left out. */
export type MenuGroups = MenuItem[][];

export const menu = $state<{ open: { x: number; y: number; title: string; groups: MenuGroups; text: boolean } | null }>({ open: null });

export function closeMenu() {
  menu.open = null;
}

export function openMenuAt(x: number, y: number, groups: MenuGroups, title = '', text = false) {
  const filled = groups.filter((g) => g.length);
  menu.open = filled.length ? { x, y, title, groups: filled, text } : null;
}

/** For `oncontextmenu`: the innermost element with a menu wins. */
export function openMenu(e: MouseEvent, groups: MenuGroups, title = '') {
  if (e.defaultPrevented || isTextField(e.target)) return;
  e.preventDefault();
  openMenuAt(e.clientX, e.clientY, groups, title);
}

/** Everything without a menu of its own. Edge's menu never shows. */
export function openDefaultMenu(e: MouseEvent) {
  if (e.defaultPrevented) return;
  e.preventDefault();
  if (!engine.started) return;
  if (isTextField(e.target)) openMenuAt(e.clientX, e.clientY, textMenu(e.target), '', true);
  else openMenuAt(e.clientX, e.clientY, appMenu());
}

type TextField = HTMLInputElement | HTMLTextAreaElement;
const isTextField = (t: EventTarget | null): t is TextField =>
  t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && /^(text|search|url|email|number|)$/.test(t.type));

// ------------------------------------------------------------ links

const SITE = 'https://music.youtube.com';
export const trackLink = (t: Track) => `${SITE}/watch?v=${t.videoId}`;

export function cardLink(c: Card): string | null {
  if (c.track) return trackLink(c.track);
  if (!c.browseId) return c.playlistId ? `${SITE}/playlist?list=${c.playlistId}` : null;
  if (c.kind === 'artist') return `${SITE}/channel/${c.browseId}`;
  if (c.browseId.startsWith('VL')) return `${SITE}/playlist?list=${c.browseId.slice(2)}`;
  return `${SITE}/browse/${c.browseId}`;
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast("Couldn't copy that");
  }
}
const copyLink = (url: string): MenuItem => ({ label: 'Copy link', icon: Link, run: () => copy(url, 'Link copied') });

// ------------------------------------------------------------ menus

/** Pages open behind Now Playing, so close it first. */
function visit(go: () => void) {
  ui.nowPlaying = false;
  go();
}

function trackPlaces(t: Track): MenuItem[] {
  const artists = t.artists.filter((a) => a.name).slice(0, 3);
  return [
    ...artists.map((a) => ({ label: artists.length > 1 ? `Go to ${a.name}` : 'Go to artist', icon: User, run: () => visit(() => openArtist(a)) })),
    ...(t.album?.id ? [{ label: 'Go to album', icon: Disc3, run: () => visit(() => nav.go({ name: 'collection', id: t.album!.id! })) }] : []),
  ];
}

function like(t: Track): MenuItem[] {
  if (!engine.loggedIn) return [];
  const on = isLiked(t);
  return [{ label: on ? 'Remove like' : 'Like', icon: on ? HeartOff : Heart, run: () => toggleLike(t) }];
}

function addTo(t: Track): MenuItem[] {
  return engine.loggedIn ? [{ label: 'Add to playlist…', icon: ListMusic, run: () => openDialog({ kind: 'add', track: t }) }] : [];
}

export const newPlaylist: MenuItem = { label: 'New playlist…', icon: Plus, run: () => openDialog({ kind: 'create' }) };

const radio = (t: Track): MenuItem => ({ label: 'Start radio', icon: Radio, run: () => player.playPlaylistId(`RDAMVM${t.videoId}`, t.videoId) });

export interface TrackPlace {
  /** Where this row sits in the queue, in the Queue panel. */
  queued?: number;
  /** Takes it out of the list it's shown in: a playlist of yours, or the history. */
  remove?: { label: string; run: () => unknown };
}

export function trackMenu(t: Track, play: () => unknown, { queued, remove }: TrackPlace = {}): MenuGroups {
  if (player.current === t && !remove) return currentMenu();
  return [
    [
      { label: 'Play', icon: Play, run: play },
      { label: 'Play next', icon: ListPlus, run: () => (queued === undefined ? player.playNext(t) : player.moveQueued(player.order.indexOf(queued), player.pos + 1)) },
      ...(queued === undefined ? [{ label: 'Add to queue', icon: ListEnd, run: () => player.enqueue(t) }] : []),
      radio(t),
    ],
    [
      ...like(t),
      ...addTo(t),
      ...(remove ? [{ ...remove, icon: ListX }] : []),
      ...(queued === undefined ? [] : [{ label: 'Remove from queue', icon: ListX, run: () => player.removeQueued(queued) }]),
    ],
    trackPlaces(t),
    [copyLink(trackLink(t))],
  ];
}

const transport = (): MenuItem[] =>
  player.current
    ? [
        { label: player.playing ? 'Pause' : 'Play', icon: player.playing ? Pause : Play, keys: 'Space', run: () => player.toggle() },
        { label: 'Next', icon: SkipForward, keys: 'Ctrl+→', run: () => player.next() },
        { label: 'Previous', icon: SkipBack, keys: 'Ctrl+←', run: () => player.prev() },
      ]
    : [];

/** The song that's playing: player bar and Now Playing. */
export function currentMenu(): MenuGroups {
  const t = player.current;
  if (!t) return appMenu();
  return [transport(), [...like(t), ...addTo(t), radio(t)], trackPlaces(t), [{ label: 'Mini player', icon: PictureInPicture2, keys: 'Ctrl+M', run: () => openMini() }, copyLink(trackLink(t))]];
}

export function cardMenu(c: Card): MenuGroups {
  if (c.track) return trackMenu(c.track, () => quickPlay(c));
  const url = cardLink(c);
  const playable = c.kind !== 'artist' && (c.playlistId || c.browseId);
  return [
    [
      ...(playable ? [{ label: 'Play', icon: Play, run: () => quickPlay(c) }] : []),
      ...(c.browseId ? [{ label: c.kind === 'artist' ? 'Go to artist' : 'Open', icon: ExternalLink, run: () => visit(() => openCard(c)) }] : []),
    ],
    url ? [copyLink(url)] : [],
    c.own && c.browseId ? [{ label: 'Delete playlist…', icon: Trash2, run: () => openDialog({ kind: 'delete', id: c.browseId!, title: c.title }) }] : [],
  ];
}

export function appMenu(): MenuGroups {
  const folded = settings.sidebarCollapsed;
  return [
    transport(),
    ui.nowPlaying
      ? []
      : [
          { label: 'Back', icon: ArrowLeft, keys: 'Alt+←', disabled: !nav.canBack, run: () => nav.back() },
          { label: 'Forward', icon: ArrowRight, disabled: !nav.canForward, run: () => nav.forward() },
          { label: 'Refresh', icon: RefreshCw, run: () => nav.refresh() },
        ],
    [
      ...(ui.nowPlaying || innerWidth <= 980
        ? []
        : [{ label: folded ? 'Show menu labels' : 'Hide menu labels', icon: folded ? PanelLeftOpen : PanelLeftClose, keys: 'Ctrl+B', run: () => (settings.sidebarCollapsed = !folded) }]),
      { label: 'Settings', icon: Settings, keys: 'Ctrl+,', run: () => visit(() => nav.go({ name: 'settings' })) },
    ],
  ];
}

function textMenu(el: TextField): MenuGroups {
  const some = el.selectionStart !== el.selectionEnd;
  // execCommand keeps undo working and tells the page the text changed.
  const edit = (command: string, text?: string) => {
    el.focus();
    document.execCommand(command, false, text);
  };
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) edit('insertText', text);
    } catch {
      toast("Couldn't paste. Try Ctrl+V");
    }
  };
  return [
    [
      { label: 'Cut', icon: Scissors, keys: 'Ctrl+X', disabled: !some, run: () => edit('cut') },
      { label: 'Copy', icon: Copy, keys: 'Ctrl+C', disabled: !some, run: () => edit('copy') },
      { label: 'Paste', icon: ClipboardPaste, keys: 'Ctrl+V', run: paste },
    ],
    [{ label: 'Select all', icon: TextSelect, keys: 'Ctrl+A', disabled: !el.value, run: () => { el.focus(); el.select(); } }],
  ];
}
