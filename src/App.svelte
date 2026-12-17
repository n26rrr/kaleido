<script lang="ts">
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '@tauri-apps/api/event';
  import { onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import CastMenu from './components/CastMenu.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import Dialog from './components/Dialog.svelte';
  import EngineSlot from './components/EngineSlot.svelte';
  import MiniPlayer from './components/MiniPlayer.svelte';
  import NowPlaying from './components/NowPlaying.svelte';
  import PlayerBar from './components/PlayerBar.svelte';
  import QueueDrawer from './components/QueueDrawer.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import Toasts from './components/Toasts.svelte';
  import TopBar from './components/TopBar.svelte';
  import Tour from './components/Tour.svelte';
  import WindowControls from './components/WindowControls.svelte';
  import { diag, engine, onLoginChange, reloadEngine, showEngineWindow } from './lib/engine.svelte';
  import './lib/discord.svelte';
  import './lib/history.svelte'; // listens from the start
  import { clearCache } from './lib/innertube/api';
  import { lyricsId, lyricsShift, shiftLabel, STEP } from './lib/lyricshift.svelte';
  import { closeMini, toggleMini } from './lib/mini.svelte';
  import { nav } from './lib/nav.svelte';
  import { player } from './lib/player/player.svelte';
  import { settings } from './lib/settings.svelte';
  import './lib/theme/look.svelte';
  import { toast } from './lib/toast.svelte';
  import { startTour, tour } from './lib/tour.svelte';
  import { setFullscreen, ui } from './lib/ui.svelte';
  import { startUpdateChecks } from './lib/updates.svelte';
  import ArtistView from './routes/ArtistView.svelte';
  import CollectionView from './routes/CollectionView.svelte';
  import History from './routes/History.svelte';
  import Home from './routes/Home.svelte';
  import Library from './routes/Library.svelte';
  import MoodView from './routes/MoodView.svelte';
  import Search from './routes/Search.svelte';
  import Settings from './routes/Settings.svelte';

  let topbar = $state<ReturnType<typeof TopBar>>();
  let main = $state<HTMLElement>();
  let scrolled = $state(false);

  $effect(() => {
    void invoke('set_close_to_tray', { on: settings.closeToTray }).catch(() => {});
  });

  // New page → back to the top.
  $effect(() => {
    nav.index;
    nav.route.name;
    main?.scrollTo({ top: 0 });
  });

  // Tray + hardware media keys arrive as ui://command.
  const unCmd = listen<string>('ui://command', ({ payload }) => {
    if (payload === 'playPause') player.toggle();
    else if (payload === 'next') player.next();
    else if (payload === 'prev') player.prev();
    else if (payload === 'reloadCss') loadUserCss(true);
  });
  onDestroy(() => unCmd.then((f) => f()));

  startUpdateChecks();

  async function loadUserCss(announce = false) {
    try {
      const css = await invoke<string>('get_user_css');
      let el = document.getElementById('user-css');
      if (!el) {
        el = document.createElement('style');
        el.id = 'user-css';
        document.head.appendChild(el);
      }
      el.textContent = css;
      if (announce) toast('user.css reloaded');
    } catch {
      /* ignore */
    }
  }
  loadUserCss();

  onLoginChange((loggedIn) => {
    clearCache();
    nav.reload();
    toast(loggedIn ? 'Signed in. Loading your music…' : 'Signed out');
  });

  // YouTube's cookie question needs more room than the mini player has.
  $effect(() => {
    if (engine.consent && ui.mini) void closeMini();
  });

  // A first install opens with a short guide, once there is something to show.
  $effect(() => {
    if (!engine.started || settings.tourDone) return;
    const t = setTimeout(startTour, 900);
    return () => clearTimeout(t);
  });

  // Slow-start hint if YouTube Music can't be reached.
  let slow = $state(false);
  setTimeout(() => {
    slow = true;
    if (!engine.ready) diag('connecting screen still up after 12s');
  }, 12000);
  function retry() {
    slow = false;
    reloadEngine();
    setTimeout(() => (slow = true), 12000);
  }

  function onKey(e: KeyboardEvent) {
    const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea');
    if (e.ctrlKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      void toggleMini();
      return;
    }
    // The mini player only has room for playback.
    if (ui.mini && e.key !== ' ' && !e.key.startsWith('Arrow')) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      ui.nowPlaying = false;
      topbar?.focusSearch();
      return;
    }
    if (e.ctrlKey && e.key === ',') {
      e.preventDefault();
      ui.nowPlaying = false;
      nav.go({ name: 'settings' });
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      settings.sidebarCollapsed = !settings.sidebarCollapsed;
      return;
    }
    if (typing) return;
    if (e.key === ' ') { e.preventDefault(); player.toggle(); }
    else if (e.key === 'ArrowRight' && e.ctrlKey) player.next();
    else if (e.key === 'ArrowLeft' && e.ctrlKey) player.prev();
    else if (e.key === 'ArrowRight') player.seek(player.position() + 5);
    else if (e.key === 'ArrowLeft') player.seek(player.position() - 5);
    else if (e.key === 'ArrowUp' && e.ctrlKey) player.setVolume(player.volume + 5);
    else if (e.key === 'ArrowDown' && e.ctrlKey) player.setVolume(player.volume - 5);
    else if (e.key.toLowerCase() === 'l' && player.current) ui.nowPlaying = !ui.nowPlaying;
    else if ((e.key === '[' || e.key === ']') && player.current) toast(`Lyrics for this song: ${shiftLabel(lyricsShift.nudge(lyricsId(), e.key === ']' ? STEP : -STEP))}`, 1600, 'lyrics-shift');
    else if ((e.key === 'F11' || (e.key.toLowerCase() === 'f' && !e.ctrlKey)) && ui.nowPlaying && (player.picture || ui.kaleido)) {
      e.preventDefault();
      setFullscreen(!ui.fullscreen);
    }
    else if (e.key.toLowerCase() === 'q') ui.queue = !ui.queue;
    else if (e.key === 'Escape') { if (ui.fullscreen) setFullscreen(false); else if (ui.queue) ui.queue = false; else ui.nowPlaying = false; }
    else if (e.altKey && e.key === 'ArrowLeft') nav.back();
  }
</script>

<svelte:window onkeydown={onKey} onmouseup={(e) => { if (e.button === 3) nav.back(); if (e.button === 4) nav.forward(); }} />

<div class="shell" class:touring={tour.step >= 0} class:mini={ui.mini}>
  <div class="backdrop"></div>
  <div class="body">
    <Sidebar />
    <main bind:this={main} onscroll={() => (scrolled = (main?.scrollTop ?? 0) > 8)} class:scrolled>
      <TopBar bind:this={topbar} />
      <div class="view">
        {#key `${nav.index}:${nav.epoch}:${nav.route.name}`}
          <div class="page" in:fade={{ duration: 180 }}>
            {#if nav.route.name === 'home'}
              <Home />
            {:else if nav.route.name === 'search'}
              <Search q={nav.route.q} />
            {:else if nav.route.name === 'library'}
              <Library tab={nav.route.tab} />
            {:else if nav.route.name === 'collection'}
              <CollectionView id={nav.route.id} seed={nav.route.seed} />
            {:else if nav.route.name === 'artist'}
              <ArtistView id={nav.route.id} seed={nav.route.seed} />
            {:else if nav.route.name === 'history'}
              <History from={nav.route.from} />
            {:else if nav.route.name === 'mood'}
              <MoodView params={nav.route.params} title={nav.route.title} />
            {:else if nav.route.name === 'settings'}
              <Settings />
            {/if}
          </div>
        {/key}
      </div>
    </main>
  </div>
  <PlayerBar />
  {#if ui.queue}<QueueDrawer />{/if}
  {#if ui.nowPlaying && player.current}<NowPlaying />{/if}
  {#if ui.mini}<MiniPlayer />{/if}
  <Toasts />
  <Dialog />
  <ContextMenu />
  <CastMenu />
  {#if tour.step >= 0}<Tour />{/if}

  {#if !engine.started}
    <div class="connecting" out:fade={{ duration: 400 }}>
      <div class="wheel spin" role="status" aria-label="Loading"></div>
      {#if slow}
        <div class="msg" in:fade>Still trying to reach YouTube Music…</div>
        <div class="help" in:fade>
          <div class="actions">
            <button class="btn btn-accent" onclick={retry}>Retry</button>
            <button class="btn btn-ghost" onclick={() => showEngineWindow()}>Show YouTube Music page</button>
            <button class="btn btn-ghost" onclick={() => invoke('open_place', { place: 'discord' }).catch((e) => toast(String(e)))}>Ask on Discord</button>
          </div>
          <p>Check your internet connection. "Show YouTube Music page" opens the hidden playback page, in case something there needs a click. Details are logged to <code>%LOCALAPPDATA%\app.kaleido.desktop\kaleido.log</code>.</p>
        </div>
      {/if}
    </div>
  {/if}

  {#if engine.consent}
    <div class="cookies" role="dialog" aria-modal="true" aria-labelledby="cookies-title">
      <div class="bar" data-tauri-drag-region><WindowControls /></div>
      <header>
        <div>
          <h1 id="cookies-title">YouTube's cookie settings</h1>
          <p>YouTube asks this before it plays anything. Pick what you like, and Kaleido carries on.</p>
        </div>
        <button class="btn btn-ghost" title="Back to YouTube's first page" onclick={() => reloadEngine()}>Start again</button>
      </header>
      <div class="page"><EngineSlot /></div>
    </div>
  {/if}
</div>

<style>
  .shell {
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
    background: var(--backdrop);
  }
  /* The guide has its own window buttons, on top of everything. */
  .touring .body :global(.win) { visibility: hidden; }
  .mini > :global(:not(.miniplayer, .toasts)) { display: none; }
  .mini > :global(.toasts) { bottom: 10px; z-index: 100; width: max-content; max-width: calc(100% - 24px); }
  .body { position: relative; z-index: 1; flex: 1; min-height: 0; display: flex; }
  main {
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    container: page / inline-size;
  }
  main :global(.topbar) { transition: background 0.25s, backdrop-filter 0.25s; }
  main.scrolled :global(.topbar) {
    background: color-mix(in srgb, var(--bg) 78%, transparent);
    backdrop-filter: blur(24px);
  }
  .view { padding: 0 var(--gutter) 40px; }
  .connecting {
    position: absolute;
    inset: 0;
    z-index: 100;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 24px;
    background: var(--bg);
  }
  .cookies { position: absolute; inset: 0; z-index: 110; display: flex; flex-direction: column; align-items: center; padding-bottom: 24px; background: var(--bg); }
  .cookies .bar { align-self: stretch; flex: none; display: flex; justify-content: flex-end; height: 36px; }
  .cookies header, .cookies .page { width: min(720px, calc(100vw - 48px)); }
  .cookies header { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin: 4px 0 18px; }
  .cookies h1 { font-size: 24px; font-weight: 800; }
  .cookies p { margin-top: 4px; color: var(--text-2); font-size: 14px; }
  .cookies .btn { flex: none; }
  .cookies .page { flex: 1; min-height: 0; max-height: 760px; }
  .wheel { width: 40px; height: 40px; border-radius: 50%; border: 4px solid var(--tonal); border-top-color: var(--accent); }
  .msg { color: var(--text-2); font-weight: 500; margin-top: 10px; }
  .help { display: grid; justify-items: center; gap: 16px; max-width: 460px; text-align: center; }
  .help .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
  .help p { color: var(--text-3); font-size: 13px; line-height: 1.5; }
  .help code { font-size: 12px; color: var(--text-2); user-select: text; }
</style>
