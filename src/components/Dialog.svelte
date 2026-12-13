<script lang="ts">
  import { listen } from '@tauri-apps/api/event';
  import { Check, LoaderCircle, Plus, X } from '@lucide/svelte';
  import { onDestroy, tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { closeDialog, dialog, openDialog } from '../lib/dialog.svelte';
  import { engine, hideAd } from '../lib/engine.svelte';
  import { api, LIKED_SONGS } from '../lib/innertube/api';
  import type { PlaylistChoice } from '../lib/innertube/models';
  import { isLiked } from '../lib/likes.svelte';
  import { nav } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';
  import { playlists } from '../lib/playlists.svelte';
  import { settings } from '../lib/settings.svelte';
  import { fold } from '../lib/tracklist';
  import { ui } from '../lib/ui.svelte';
  import { fmtTime } from '../lib/util';
  import Artwork from './Artwork.svelte';
  import EngineSlot from './EngineSlot.svelte';

  let el = $state<HTMLDivElement>();
  let before: HTMLElement | null = null;
  /** What is being sent to YouTube: a playlist's id, or the form's own button. */
  let busy = $state('');
  let error = $state('');
  let name = $state('');
  let query = $state('');
  let choices = $state<PlaylistChoice[] | null>(null);
  const shown = $derived((choices ?? []).filter((c) => !query.trim() || fold(c.title).includes(fold(query))));

  const art = (c: PlaylistChoice) => c.thumb || (playlists.all.find((p) => p.browseId === `VL${c.id}`)?.thumb ?? '');

  $effect(() => {
    const d = dialog.open;
    if (!d) return;
    busy = error = name = query = '';
    choices = null;
    if (d.kind === 'add') {
      api
        .playlistChoices(d.track.videoId)
        .then((all) => { if (dialog.open === d) choices = all.map((c) => ({ ...c, has: c.has || (`VL${c.id}` === LIKED_SONGS && isLiked(d.track)) })); })
        .catch(() => { if (dialog.open === d) { choices = []; error = "Couldn't load your playlists. Try again in a moment."; } });
    }
    before ??= document.activeElement as HTMLElement | null;
    void tick().then(() => (el?.querySelector<HTMLElement>('[data-first]') ?? el)?.focus({ preventScroll: true }));
  });
  $effect(() => {
    if (dialog.open) return;
    before?.focus?.({ preventScroll: true });
    before = null;
  });
  $effect(() => {
    nav.index;
    closeDialog();
  });

  // Skipping an ad: YouTube's player goes away with the dialog, and the dialog with the ad.
  $effect(() => {
    if (dialog.open?.kind === 'skip') return () => void hideAd();
  });
  $effect(() => {
    if (dialog.open?.kind === 'skip' && (!player.ad || (ui.nowPlaying && player.picture))) closeDialog();
  });
  // Escape while YouTube's player has the keyboard.
  const un = listen<string>('ui://video', ({ payload }) => {
    if (payload === 'escape' && dialog.open?.kind === 'skip') closeDialog();
  });
  onDestroy(() => un.then((f) => f()));

  async function send(what: string, work: () => Promise<void>, failed: string) {
    if (busy) return;
    const d = dialog.open;
    busy = what;
    error = '';
    try {
      await work();
      if (dialog.open === d) closeDialog();
    } catch {
      if (dialog.open === d) error = failed;
    } finally {
      busy = '';
    }
  }

  // Ahead of the app's own shortcuts: Space must not pause the music in here.
  function onKey(e: KeyboardEvent) {
    if (!dialog.open) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); closeDialog(); }
    if (e.key !== 'Tab' || !el) return;
    const stops = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input')];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? at <= 0 : at === stops.length - 1) {
      e.preventDefault();
      stops.at(e.shiftKey ? -1 : 0)?.focus();
    }
  }
</script>

<svelte:window onkeydowncapture={onKey} />

{#if dialog.open}
  {@const d = dialog.open}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Escape does the same) -->
  <div class="shade" class:on-dark={ui.nowPlaying} transition:fade={{ duration: 120 }} onpointerdown={(e) => e.target === e.currentTarget && closeDialog()}>
    <div bind:this={el} id="kaleido-dialog" class="dialog" class:wide={d.kind === 'ads'} class:player={d.kind === 'skip'} role="dialog" aria-modal="true" aria-labelledby="kaleido-dialog-title" tabindex="-1">
      <header>
        <h2 id="kaleido-dialog-title">{{ add: 'Add to playlist', create: 'New playlist', delete: 'Delete playlist?', ads: 'Block ads?', skip: 'Skip the ad' }[d.kind]}</h2>
        <button class="icon-btn" aria-label="Close" onclick={closeDialog}><X size={18} /></button>
      </header>

      {#if d.kind === 'add'}
        <p class="what">{d.track.title}</p>
        <button class="choice new" data-first onclick={() => openDialog({ kind: 'create', track: d.track })}>
          <span class="plus"><Plus size={20} /></span><span class="name">New playlist</span>
        </button>
        {#if (choices?.length ?? 0) > 8}
          <input class="field" bind:value={query} placeholder="Find a playlist" aria-label="Find a playlist" spellcheck="false" />
        {/if}
        <div class="list">
          {#if !choices}
            {#each Array(3) as _}<div class="skeleton sk"></div>{/each}
          {:else}
            {#each shown as c (c.id)}
              <button class="choice" disabled={!!busy || c.has} onclick={() => send(c.id, () => playlists.add(c.id, c.title, d.track), `Couldn't add it to “${c.title}”. Try again.`)}>
                <span class="pic"><Artwork src={art(c)} size={96} radius="min(8px, var(--r-item))" /></span>
                <span class="name">{c.title}</span>
                {#if busy === c.id}<LoaderCircle size={17} class="spin" />{:else if c.has}<span class="has"><Check size={15} /> Added</span>{/if}
              </button>
            {:else}
              {#if !error}<p class="none">{query.trim() ? `No playlist matches “${query}”.` : "You don't have any playlists yet."}</p>{/if}
            {/each}
          {/if}
        </div>
      {:else if d.kind === 'create'}
        <form onsubmit={(e) => { e.preventDefault(); const title = name.trim(); if (title) void send('form', () => playlists.create(title, d.track), "Couldn't create it. Try again."); }}>
          {#if d.track}<p class="what">Starts with {d.track.title}</p>{/if}
          <input class="field" data-first bind:value={name} maxlength="150" placeholder="Name" aria-label="Playlist name" spellcheck="false" />
          <p class="note">Only you can see it.</p>
          <div class="buttons">
            <button type="button" class="btn btn-ghost" onclick={closeDialog}>Cancel</button>
            <button class="btn btn-accent" disabled={!name.trim() || !!busy}>{busy ? 'Creating…' : 'Create'}</button>
          </div>
        </form>
      {:else if d.kind === 'ads'}
        <ul class="risks">
          <li><b>It's against YouTube's rules.</b> It doesn't allow ad blockers and takes action against apps that have one.</li>
          <li><b>Your account is your own risk.</b> {engine.loggedIn ? "You're signed in with Google, and" : 'If you sign in with Google,'} YouTube could limit an account that blocks ads.</li>
          <li><b>Music can stop working.</b> Songs may buffer or refuse to play, and ads can still get through.</li>
          <li><b>Artists earn from ads.</b> YouTube Music Premium has no ads and still pays them.</li>
        </ul>
        <p class="note">You can switch it off again at any time.</p>
        <div class="buttons">
          <button class="btn btn-ghost" data-first onclick={closeDialog}>Keep ads</button>
          <button class="btn btn-accent" onclick={() => { settings.adBlocker = true; closeDialog(); }}>Block ads anyway</button>
        </div>
      {:else if d.kind === 'skip'}
        <div class="screen"><EngineSlot /></div>
        <p class="note tip">
          {player.ad?.skippable ? "Press Skip on YouTube's player. It only counts if you press it yourself." : player.ad?.skipIn ? `You can skip in ${player.ad.skipIn}` : "This one can't be skipped yet."}
          {#if player.ad?.d}<span class="left">{fmtTime(Math.max(0, player.ad.d - player.ad.t))} left</span>{/if}
        </p>
      {:else}
        <p class="note big">“{d.title}” will be deleted from your YouTube account, on every device. This can't be undone. The songs themselves stay on YouTube Music.</p>
        <div class="buttons">
          <button class="btn btn-ghost" data-first onclick={closeDialog}>Keep it</button>
          <button class="btn danger" disabled={!!busy} onclick={() => send('form', () => playlists.delete(d.id, d.title), "Couldn't delete it. Try again.")}>{busy ? 'Deleting…' : 'Delete'}</button>
        </div>
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </div>
  </div>
{/if}

<style>
  .shade { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(0, 0, 0, 0.5); }
  .dialog {
    width: min(400px, calc(100vw - 32px));
    max-height: min(560px, calc(100vh - 80px));
    display: flex;
    flex-direction: column;
    padding: 20px;
    border-radius: min(24px, var(--r-panel));
    background: var(--popover);
    color: var(--text);
    box-shadow: inset 0 0 0 1px var(--line), 0 30px 80px -20px rgba(0, 0, 0, 0.7);
    outline: none;
  }
  .wide { width: min(480px, calc(100vw - 32px)); max-height: calc(100vh - 32px); }
  .player { --w: min(700px, calc(100vw - 72px), calc((100vh - 170px) * 16 / 9)); width: calc(var(--w) + 40px); max-height: none; }
  .screen { width: var(--w); aspect-ratio: 16 / 9; margin-top: 4px; }
  .tip { display: flex; justify-content: space-between; gap: 16px; margin-top: 14px; }
  .left { flex: none; font-variant-numeric: tabular-nums; }
  header { display: flex; align-items: center; justify-content: space-between; margin: -4px -6px 6px 0; }
  h2 { font-size: 22px; font-weight: 800; }
  .what { color: var(--text-2); font-size: 14px; margin-bottom: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: none; }
  .list { overflow-y: auto; min-height: 0; margin: 4px -8px 0; padding: 0 8px; }
  .choice { display: flex; align-items: center; gap: 12px; width: 100%; padding: 6px 8px; border-radius: var(--r-item); text-align: left; font-weight: 600; font-size: 14.5px; flex: none; }
  .choice:not(:disabled):hover { background: var(--surface-hover); }
  .choice:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .choice:disabled { cursor: default; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pic, .plus { width: 42px; height: 42px; flex: none; }
  .plus { display: grid; place-items: center; border-radius: min(8px, var(--r-item)); background: color-mix(in srgb, var(--accent) 24%, transparent); }
  .has { display: inline-flex; align-items: center; gap: 5px; color: var(--text-3); font-size: 13px; }
  .field { width: 100%; height: 44px; flex: none; padding: 0 14px; margin: 6px 0; border: 0; border-radius: min(14px, var(--r-item)); outline: none; font-size: 15px; color: var(--text); background: var(--surface-hover); }
  .field:focus { box-shadow: inset 0 0 0 2px var(--accent); }
  .field::placeholder { color: var(--text-3); }
  .note { color: var(--text-3); font-size: 13px; }
  .note.big { color: var(--text-2); font-size: 14.5px; line-height: 1.55; margin-top: 4px; user-select: text; }
  .risks { display: grid; gap: 10px; min-height: 0; overflow-y: auto; margin: 8px 0 12px; padding: 14px 16px 14px 32px; border-radius: min(18px, var(--r-item)); background: var(--surface); color: var(--text-2); font-size: 14px; line-height: 1.5; user-select: text; }
  .risks b { color: var(--text); }
  .none { color: var(--text-3); padding: 12px 8px; }
  .sk { height: 50px; margin: 4px 0; border-radius: var(--r-item); }
  .buttons { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
  .btn:disabled { opacity: 0.5; pointer-events: none; }
  .danger { background: #d92d45; color: #fff; }
  .danger:hover { background: #c22339; }
  .error { color: #ff8589; font-size: 13.5px; margin-top: 12px; }
  :global([data-scheme='light']) .error { color: #c62a2f; }
</style>
