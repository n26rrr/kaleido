<script lang="ts">
  import Stretch from '../components/Stretch.svelte';
  import { Trash2 } from '@lucide/svelte';
  import TrackRow from '../components/TrackRow.svelte';
  import { engine } from '../lib/engine.svelte';
  import { byDay } from '../lib/heard';
  import { history } from '../lib/history.svelte';
  import { api } from '../lib/innertube/api';
  import type { Shelf, Track } from '../lib/innertube/models';
  import { nav } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';

  let { from = 'here' }: { from?: 'here' | 'youtube' } = $props();
  const youtube = $derived(from === 'youtube' && engine.loggedIn);

  let theirs = $state<Shelf[] | null>(null);
  let error = $state('');
  let confirming = $state(false);

  const days = $derived(byDay(history.list, Date.now()));

  $effect(() => {
    nav.epoch;
    if (!youtube) return;
    theirs = null;
    error = '';
    api.history().then((s) => (theirs = s)).catch((e) => (error = (e as Error).message));
  });

  const HERE = "What you've played in Kaleido. This list stays on this PC.";

  const play = (t: Track) => void player.playRadio(t);
  function clear() {
    if (!confirming) { confirming = true; return; }
    confirming = false;
    history.clear();
  }
</script>

<div class="history">
  <h1 class="rise"><Stretch text="Listening" /> <span class="tone"><Stretch text="history" /></span></h1>

  {#if engine.loggedIn || history.list.length}
    <div class="bar">
      {#if !engine.loggedIn}<p class="note">{HERE}</p>{:else}
        <button class="tab" class:active={!youtube} onclick={() => nav.replace({ name: 'history' })}>In Kaleido</button>
        <button class="tab" class:active={youtube} onclick={() => nav.replace({ name: 'history', from: 'youtube' })}>YouTube Music</button>
      {/if}
      {#if !youtube && history.list.length}
        <button class="tab clear" class:danger={confirming} onclick={clear} onblur={() => (confirming = false)}><Trash2 size={16} /> {confirming ? 'Sure? Clear it' : 'Clear'}</button>
      {/if}
    </div>
  {/if}

  {#if youtube}
    <p class="note">Everything your YouTube Music account has played, on every device.</p>
    {#if error}
      <p class="muted">Couldn't load your history: {error}</p>
    {:else if !theirs}
      {#each Array(8) as _}<div class="skeleton sk"></div>{/each}
    {:else}
      {#each theirs as day}
        <h2>{day.title}</h2>
        <div class="tracks">{#each day.tracks as t}<TrackRow track={t} showAlbum onplay={() => play(t)} />{/each}</div>
      {:else}
        <p class="muted">Nothing here. History may be paused in your YouTube settings.</p>
      {/each}
    {/if}
  {:else}
    {#if engine.loggedIn || !history.list.length}<p class="note">{HERE}</p>{/if}
    {#each days as day (day.title)}
      <h2>{day.title}</h2>
      <div class="tracks">
        {#each day.items as h (h.at)}
          <TrackRow track={h.track} showAlbum onplay={() => play(h.track)} remove={{ label: 'Remove from history', run: () => history.remove(h) }} />
        {/each}
      </div>
    {:else}
      <p class="muted">Nothing yet. Songs show up here once you've listened for 30 seconds.</p>
    {/each}
  {/if}
</div>

<style>
  h1 { font-size: clamp(36px, 7cqi, 76px); font-weight: 750; letter-spacing: -0.004em; line-height: 1; padding: clamp(6px, 2cqi, 18px) 0 clamp(20px, 3.5cqi, 30px); }
  h2 { font-size: 22px; font-weight: 750; margin: 28px 0 10px; }
  .bar { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }
  .clear { margin-left: auto; }
  .clear.danger, .clear.danger:hover { background: #d92d45; color: #fff; }
  .note { color: var(--text-3); font-size: 14px; }
  .muted { color: var(--text-2); font-size: 16px; margin-top: 18px; }
  .sk { height: 54px; margin-top: 10px; }
</style>
