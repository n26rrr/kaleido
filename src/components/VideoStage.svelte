<script lang="ts">
  import { listen } from '@tauri-apps/api/event';
  import { invoke } from '@tauri-apps/api/core';
  import { LoaderCircle } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import { cast } from '../lib/cast/cast.svelte';
  import { closeDialog, dialog } from '../lib/dialog.svelte';
  import { call, engine } from '../lib/engine.svelte';
  import { closeMenu, currentMenu, menu, openMenuAt } from '../lib/menu.svelte';
  import { player } from '../lib/player/player.svelte';
  import { settings } from '../lib/settings.svelte';
  import { setFullscreen, ui } from '../lib/ui.svelte';

  /**
   * The space YouTube's own player fills. The player is a separate page that Rust
   * lays over this box (see video.rs), so nothing of ours can be drawn on top of it.
   * Where the right-click menu or a dialog is open, the player gets a hole for it to show through.
   * In full screen the bottom `bar` pixels are left uncovered for the controls.
   */
  let { bar = 0, onactivity }: { bar?: number; onactivity?: () => void } = $props();

  let slot = $state<HTMLDivElement>();
  let last = '';
  let shown = '';
  let raf = 0;

  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!slot) return;
    if (!ui.nowPlaying) {
      // Now Playing is sliding away: take the video off before it's left behind.
      if (shown) void invoke('video_hide');
      shown = last = '';
      return;
    }
    const r = slot.getBoundingClientRect();
    const full = ui.fullscreen;
    const k = devicePixelRatio; // Windows wants real pixels
    const m = document.getElementById('kaleido-dialog') ?? document.getElementById('kaleido-menu') ?? document.getElementById('kaleido-cast');
    const mr = m?.getBoundingClientRect();
    const hole = m && mr ? { x: (mr.x - r.x) * k, y: (mr.y - r.y) * k, w: mr.width * k, h: mr.height * k, radius: parseFloat(getComputedStyle(m).borderTopLeftRadius) * k || 0 } : null;
    const rect = { x: r.x * k, y: r.y * k, w: r.width * k, h: r.height * k, radius: full ? 0 : parseFloat(getComputedStyle(slot).borderTopLeftRadius) * k || 0, cut: full ? bar * k : 0, hole };
    const key = JSON.stringify(rect);
    // Wait until it has held still for a frame, so it doesn't chase the opening animation.
    if (key === last && key !== shown && r.width > 10 && r.height > 10) {
      shown = key;
      void invoke('video_show', { slot: rect });
    }
    last = key;
  };
  raf = requestAnimationFrame(loop);

  $effect(() => {
    if (!engine.ready) return;
    // Also after the engine page reloads: it starts out hidden and unstyled.
    shown = '';
    void call('videoView', { on: true, quality: settings.videoQuality }).catch(() => {});
  });

  const un = listen<string>('ui://video', ({ payload }) => {
    onactivity?.();
    if (menu.open && payload !== 'move') return closeMenu();
    if (cast.menu && payload !== 'move') return void (cast.menu = null);
    if (dialog.open) return payload === 'click' || payload === 'escape' ? closeDialog() : undefined;
    if (payload === 'click' || payload === 'space') player.toggle();
    else if (payload === 'dblclick' || payload === 'fullscreen') setFullscreen(!ui.fullscreen);
    else if (payload === 'escape') { if (ui.fullscreen) setFullscreen(false); else ui.nowPlaying = false; }
    else if (payload === 'left') player.seek(player.position() - 5);
    else if (payload === 'right') player.seek(player.position() + 5);
    else if (payload === 'up') player.setVolume(player.volume + 5);
    else if (payload === 'down') player.setVolume(player.volume - 5);
  });

  // A right-click on the video, in pixels from its corner.
  const unMenu = listen<{ x: number; y: number }>('ui://video-menu', ({ payload }) => {
    const r = slot?.getBoundingClientRect();
    if (r) openMenuAt(r.x + payload.x, r.y + payload.y, currentMenu(), player.current?.title);
  });

  onDestroy(() => {
    cancelAnimationFrame(raf);
    un.then((f) => f());
    unMenu.then((f) => f());
    void invoke('video_hide');
    void call('videoView', { on: false }).catch(() => {});
    setFullscreen(false);
  });
</script>

<div class="slot" bind:this={slot}><LoaderCircle size={34} class="spin" /></div>

<style>
  .slot {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    border-radius: min(18px, var(--r-panel));
    background: #000;
    color: rgba(255, 255, 255, 0.5);
    box-shadow: 0 40px 90px -30px rgba(0, 0, 0, 0.8);
  }
</style>
