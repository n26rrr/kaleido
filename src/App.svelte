<script lang="ts">
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '@tauri-apps/api/event';
  import { onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import AdCard from './components/AdCard.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import Logo from './components/Logo.svelte';
  import Wordmark from './components/Wordmark.svelte';
  import NowPlaying from './components/NowPlaying.svelte';
  import PlayerBar from './components/PlayerBar.svelte';
  import QueueDrawer from './components/QueueDrawer.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import Toasts from './components/Toasts.svelte';
  import TopBar from './components/TopBar.svelte';
  import { diag, engine, onLoginChange, reloadEngine, showEngineWindow } from './lib/engine.svelte';
  import { clearCache } from './lib/innertube/api';
  import { nav } from './lib/nav.svelte';
  import { player } from './lib/player/player.svelte';
  import { settings } from './lib/settings.svelte';
  import './lib/theme/look.svelte';
  import { toast } from './lib/toast.svelte';
  import { setFullscreen, ui } from './lib/ui.svelte';
  import { startUpdateChecks } from './lib/updates.svelte';
  import ArtistView from './routes/ArtistView.svelte';
  import CollectionView from './routes/CollectionView.svelte';
  import Home from './routes/Home.svelte';
  import Library from './routes/Library.svelte';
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
    if (!loggedIn) player.liked = {};
    toast(loggedIn ? 'Signed in. Loading your music…' : 'Signed out');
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
    else if ((e.key === 'F11' || (e.key.toLowerCase() === 'f' && !e.ctrlKey)) && ui.nowPlaying && player.video === 'on') {
      e.preventDefault();
      setFullscreen(!ui.fullscreen);
    }
    else if (e.key.toLowerCase() === 'q') ui.queue = !ui.queue;
    else if (e.key === 'Escape') { if (ui.fullscreen) setFullscreen(false); else if (ui.queue) ui.queue = false; else ui.nowPlaying = false; }
    else if (e.altKey && e.key === 'ArrowLeft') nav.back();
  }
</script>

<svelte:window onkeydown={onKey} onmouseup={(e) => { if (e.button === 3) nav.back(); if (e.button === 4) nav.forward(); }} />

<div class="shell">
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
            {:else if nav.route.name === 'settings'}
              <Settings />
            {/if}
          </div>
        {/key}
      </div>
    </main>
  </div>
  {#if player.ad && !ui.nowPlaying}<AdCard floating />{/if}
  <PlayerBar />
  {#if ui.queue}<QueueDrawer />{/if}
  {#if ui.nowPlaying && player.current}<NowPlaying />{/if}
  <Toasts />
  <ContextMenu />

  {#if !engine.started}
    <div class="connecting" out:fade={{ duration: 400 }}>
      <div class="splash">
        <div class="bloom"><Logo size={92} beat /></div>
        <div class="name"><Wordmark /></div>
      </div>
      {#if engine.consent}
        <div class="msg" in:fade>YouTube is asking about cookies first.</div>
        <div class="help" in:fade>
          <p>Make your choice in the window that just opened. Kaleido carries on by itself once it's done. This only happens once.</p>
          <div class="actions">
            <button class="btn btn-ghost" onclick={() => showEngineWindow()}>Show that window</button>
          </div>
        </div>
      {:else}
      <div class="msg">{slow ? 'Still trying to reach YouTube Music…' : 'Tuning in…'}</div>
      {/if}
      {#if slow && !engine.consent}
        <div class="help" in:fade>
          <div class="actions">
            <button class="btn btn-accent" onclick={retry}>Retry</button>
            <button class="btn btn-ghost" onclick={() => showEngineWindow()}>Show YouTube Music page</button>
          </div>
          <p>Check your internet connection. "Show YouTube Music page" opens the hidden playback page, in case something there (like a consent prompt) needs a click. Details are logged to <code>%LOCALAPPDATA%\app.kaleido.desktop\kaleido.log</code>.</p>
        </div>
      {/if}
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
  .body { position: relative; z-index: 1; flex: 1; min-height: 0; display: flex; }
  main {
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    border-radius: calc(var(--r-panel) + 2px) 0 0 0;
    container: page / inline-size;
    background: rgb(var(--tint) / 0.025);
    box-shadow: inset 1px 1px 0 rgb(var(--tint) / 0.05);
  }
  main :global(.topbar) { transition: background 0.25s, backdrop-filter 0.25s; }
  main.scrolled :global(.topbar) {
    background: color-mix(in srgb, var(--bg) 70%, transparent);
    backdrop-filter: blur(24px) saturate(150%);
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
  .connecting {
    background:
      radial-gradient(40% 40% at 50% 42%, rgb(var(--tint) / 0.07), transparent 70%),
      var(--bg);
  }
  .splash { display: grid; justify-items: center; }
  .bloom {
    margin-bottom: 24px;
    color: var(--text);
  }
  .name { font-size: 60px; line-height: 1; }
  .msg { color: var(--text-2); font-weight: 500; margin-top: 10px; }
  .help { display: grid; justify-items: center; gap: 16px; max-width: 460px; text-align: center; }
  .help .actions { display: flex; gap: 10px; }
  .help p { color: var(--text-3); font-size: 13px; line-height: 1.5; }
  .help code { font-size: 12px; color: var(--text-2); user-select: text; }
</style>
