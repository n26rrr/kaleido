// The mini player: the whole window becomes a small card that stays on top of other apps.
// Rust moves and sizes the window (src-tauri/src/mini.rs); this decides what's in it.
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { cast } from './cast/cast.svelte';
import { closeDialog, dialog, openSkip } from './dialog.svelte';
import { closeMenu } from './menu.svelte';
import { player } from './player/player.svelte';
import { settings } from './settings.svelte';
import { toast } from './toast.svelte';
import { setFullscreen, ui } from './ui.svelte';

/** Must match what MiniPlayer.svelte draws. */
const HEIGHT = 180;
const LYRICS = 68;

const KEY = 'kaleido.mini'; // where it was last left
let before = { nowPlaying: false, queue: false };
let busy = false;
let watching = false;
/** Skipping an ad needs the full window; this brings the mini player back afterwards. */
let comeBack = $state(false);

const spot = (): unknown => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
const resize = () => invoke('mini_show', { height: HEIGHT + (settings.miniLyrics ? LYRICS : 0), ratio: devicePixelRatio, spot: spot() });

let timer = 0;
void getCurrentWindow().onMoved(({ payload }) => {
  clearTimeout(timer);
  if (!watching || payload.x <= -32000) return; // Windows parks minimised windows there
  timer = window.setTimeout(() => watching && localStorage.setItem(KEY, JSON.stringify({ x: payload.x, y: payload.y })), 250);
});

export async function openMini() {
  if (ui.mini || busy || !player.current) return;
  busy = true;
  closeDialog();
  closeMenu();
  cast.menu = null;
  before = { nowPlaying: ui.nowPlaying, queue: ui.queue };
  setFullscreen(false);
  ui.nowPlaying = ui.queue = false;
  ui.mini = true;
  try {
    await resize();
    watching = true;
  } catch {
    ui.mini = false;
    toast("Couldn't open the mini player");
  } finally {
    busy = false;
  }
}

/** Back to the full window, with the panels that were open. */
export async function closeMini(show: Partial<typeof before> = before) {
  if (!ui.mini || busy) return;
  busy = true;
  watching = false;
  clearTimeout(timer);
  try {
    await invoke('mini_hide');
  } finally {
    ui.mini = busy = false;
    ui.nowPlaying = !!show.nowPlaying && !!player.current;
    ui.queue = !!show.queue;
  }
}

export const toggleMini = () => (ui.mini ? closeMini() : openMini());

export async function toggleMiniLyrics() {
  settings.miniLyrics = !settings.miniLyrics;
  await resize();
}

/** YouTube's ad player doesn't fit in the card: skip it in the full window, then come back. */
export async function skipFromMini() {
  const was = before;
  await closeMini({});
  await openSkip();
  before = was;
  comeBack = true;
}
$effect.root(() => {
  $effect(() => {
    if (!comeBack || dialog.open) return;
    comeBack = false;
    const was = before;
    void openMini().then(() => (before = was));
  });
});
