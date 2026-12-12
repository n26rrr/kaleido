<script lang="ts">
  import Card from '../components/Card.svelte';
  import ListTools from '../components/ListTools.svelte';
  import SignInCard from '../components/SignInCard.svelte';
  import { engine } from '../lib/engine.svelte';
  import { api } from '../lib/innertube/api';
  import type { Card as CardT } from '../lib/innertube/models';
  import { nav } from '../lib/nav.svelte';
  import { fold } from '../lib/tracklist';

  let { tab = 'playlists' }: { tab?: 'playlists' | 'albums' | 'artists' } = $props();

  const tabs = [
    { id: 'playlists', label: 'Playlists' },
    { id: 'albums', label: 'Albums' },
    { id: 'artists', label: 'Artists' },
  ] as const;

  let cards = $state<CardT[]>([]);
  let loading = $state(false);
  let error = $state('');

  const SORTS = [
    { key: 'recent', label: 'Recent activity', asc: 'Newest first', desc: 'Oldest first' },
    { key: 'title', label: 'Name', asc: 'A to Z', desc: 'Z to A' },
  ];
  let query = $state('');
  let sortKey = $state('recent');
  let desc = $state(false);
  const shown = $derived.by(() => {
    const q = fold(query);
    const list = cards.filter((c) => !q || fold(`${c.title} ${c.subtitle}`).includes(q));
    if (sortKey === 'title') list.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
    return desc ? list.reverse() : list;
  });

  const LIKED: CardT = { kind: 'playlist', title: 'Liked songs', subtitle: 'Everything you ♥', thumb: '', browseId: 'VLLM' };

  $effect(() => {
    nav.epoch;
    const t = tab;
    if (!engine.loggedIn) return;
    loading = true;
    error = '';
    api
      .library(t)
      .then((c) => (cards = t === 'playlists' ? [LIKED, ...c.filter((x) => x.browseId !== 'VLLM')] : c))
      .catch((e) => (error = (e as Error).message))
      .finally(() => (loading = false));
  });
</script>

<div class="library">
  <h1 class="rise">Your <span class="grad">library</span></h1>

  {#if !engine.loggedIn}
    <div class="rise"><SignInCard big /></div>
  {:else}
    <div class="tabs">
      {#each tabs as t}
        <button class="tab" class:active={tab === t.id} onclick={() => nav.replace({ name: 'library', tab: t.id })}>{t.label}</button>
      {/each}
    </div>
    {#if loading}
      <div class="grid">{#each Array(10) as _}<div class="skeleton sk"></div>{/each}</div>
    {:else if error}
      <p class="muted">Couldn't load your library: {error}</p>
    {:else if !cards.length}
      <p class="muted">Nothing here yet. Save some {tab} on YouTube Music and they'll show up.</p>
    {:else}
      <ListTools bind:query {sortKey} {desc} options={SORTS} placeholder="Search your {tab}" onsort={(k, d) => { sortKey = k; desc = d; }} />
      <div class="grid rise">{#each shown as card (card.browseId ?? card.title)}<Card {card} />{/each}</div>
      {#if !shown.length}<p class="muted">Nothing here matches “{query}”.</p>{/if}
    {/if}
  {/if}
</div>

<style>
  h1 { font-size: clamp(40px, 9cqi, 100px); font-weight: 800; letter-spacing: -0.045em; line-height: 0.95; padding: clamp(6px, 2cqi, 18px) 0 clamp(20px, 3.5cqi, 30px); }
  .tabs { flex-wrap: wrap; }
  .grad { background: linear-gradient(100deg, var(--accent), var(--accent-2) 60%, var(--accent-3)); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .tabs { display: flex; gap: 8px; margin-bottom: 30px; }
  .tab {
    height: 40px; padding: 0 20px; border-radius: var(--r-pill); font-weight: 650;
    background: var(--surface); color: var(--text-2); transition: all 0.2s var(--ease);
  }
  .tab:hover { color: var(--text); background: var(--surface-hover); }
  .tab.active { background: var(--accent); color: var(--accent-ink); box-shadow: 0 10px 24px -10px var(--accent); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(140px, 22cqi, 196px), 1fr)); gap: clamp(20px, 3cqi, 30px) clamp(16px, 3cqi, 28px); }
  .grid :global(.card) { width: auto; }
  .sk { height: 250px; border-radius: var(--r-lg); }
  .muted { color: var(--text-2); font-size: 16px; }
</style>
