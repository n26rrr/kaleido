import { getCurrentWindow } from '@tauri-apps/api/window';

export const ui = $state({ nowPlaying: false, queue: false, fullscreen: false, /** Now Playing shows the kaleidoscope. */ kaleido: false, /** Shrunk to the mini player (see mini.svelte.ts). */ mini: false });

/** Music videos can take over the whole screen. */
export function setFullscreen(on: boolean) {
  if (ui.fullscreen === on) return;
  ui.fullscreen = on;
  void getCurrentWindow().setFullscreen(on);
}
