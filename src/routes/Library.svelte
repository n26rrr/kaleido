<script lang="ts">
  import Stretch from '../components/Stretch.svelte';
  import { Plus } from '@lucide/svelte';
  import Card from '../components/Card.svelte';
  import ListTools from '../components/ListTools.svelte';
  import SignInCard from '../components/SignInCard.svelte';
  import { openDialog } from '../lib/dialog.svelte';
  import { engine } from '../lib/engine.svelte';
  import { api, LIKED_SONGS } from '../lib/innertube/api';
  import type { Card as CardT } from '../lib/innertube/models';
  import { nav } from '../lib/nav.svelte';
  import { playlists } from '../lib/playlists.svelte';
  import { fold } from '../lib/tracklist';

  let { tab = 'playlists' }: { tab?: 'playlists' | 'albums' | 'artists' } = $props();

  const tabs = [
    { id: 'playlists', label: 'Playlists' },
    { id: 'albums', label: 'Albums' },
    { id: 'artists', label: 'Artists' },
  ] as const;

  let loaded = $state<CardT[]>([]);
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

  const LIKED: CardT = { kind: 'playlist', title: 'Liked songs', subtitle: 'Everything you ♥', thumb: '', browseId: LIKED_SONGS };
  // New and deleted playlists show at once, so those come from the shared list.
  const cards = $derived(tab === 'playlists' ? [LIKED, ...playlists.all.filter((x) => x.browseId !== LIKED_SONGS)] : loaded);

  $effect(() => {
    nav.epoch;
    const t = tab;
    if (!engine.loggedIn) return;
    loading = true;
    error = '';
    const load = t === 'playlists' ? playlists.load() : api.library(t).then((c) => { if (t === tab) loaded = c; });
    load
      .catch((e) => (error = (e as Error).message))
      .finally(() => (loading = false));
  });
</script>

<div class="library">
  <h1 class="rise"><Stretch text="Your" /> <span class="tone"><Stretch text="library" /></span></h1>

  {#if !engine.loggedIn}
    <div class="rise"><SignInCard big /></div>
  {:else}
    <div class="tabs">
      {#each tabs as t}
        <button class="tab" class:active={tab === t.id} onclick={() => nav.replace({ name: 'library', tab: t.id })}>{t.label}</button>
      {/each}
      {#if tab === 'playlists'}
        <button class="tab new" onclick={() => openDialog({ kind: 'create' })}><Plus size={17} /> New playlist</button>
      {/if}
    </div>
    {#if loading && !(tab === 'playlists' && playlists.all.length)}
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
  h1 { font-size: clamp(36px, 7cqi, 76px); font-weight: 750; letter-spacing: -0.004em; line-height: 1; padding: clamp(6px, 2cqi, 18px) 0 clamp(20px, 3.5cqi, 30px); }
  .tabs { flex-wrap: wrap; }
  .tabs { display: flex; gap: 6px; margin-bottom: 30px; }
  .new { margin-left: auto; padding: 0 18px 0 14px; background: var(--tonal); color: var(--on-tonal); }
  .new:hover { background: var(--tonal-hover); color: var(--on-tonal); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(140px, 22cqi, 196px), 1fr)); gap: clamp(20px, 3cqi, 30px) clamp(16px, 3cqi, 28px); }
  .grid :global(.card) { width: auto; }
  .sk { height: 250px; border-radius: var(--r-lg); }
  .muted { color: var(--text-2); font-size: 16px; }
</style>
