<script lang="ts">
  import { Play, Shuffle } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import HeroHeader from '../components/HeroHeader.svelte';
  import SignInCard from '../components/SignInCard.svelte';
  import TrackRow from '../components/TrackRow.svelte';
  import { engine } from '../lib/engine.svelte';
  import { api } from '../lib/innertube/api';
  import type { Card, Collection } from '../lib/innertube/models';
  import { openArtist } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';

  let { id, seed }: { id: string; seed?: Card } = $props();

  let col = $state<Collection | null>(null);
  let error = $state('');
  let expanded = $state(false);
  let loadingMore = false;
  let sentinel = $state<HTMLDivElement>();

  $effect(() => {
    const cid = id;
    col = null;
    error = '';
    expanded = false;
    api
      .collection(cid)
      .then((c) => cid === id && (col = c))
      .catch((e) => (error = (e as Error).message));
  });

  async function more() {
    if (!col?.continuation || loadingMore) return;
    loadingMore = true;
    try {
      const r = await api.collectionMore(col.continuation);
      col = { ...col, tracks: [...col.tracks, ...r.tracks], continuation: r.continuation };
    } catch {
      if (col) col = { ...col, continuation: undefined };
    } finally {
      loadingMore = false;
    }
  }
  const io = new IntersectionObserver((e) => e[0]?.isIntersecting && more(), { rootMargin: '800px' });
  $effect(() => {
    if (sentinel) io.observe(sentinel);
    return () => sentinel && io.unobserve(sentinel);
  });
  onDestroy(() => io.disconnect());

  const isAlbum = $derived(id.startsWith('MPRE'));
  const title = $derived(col?.title || seed?.title || '');
  const thumb = $derived(col?.thumb || seed?.thumb || '');
  const label = $derived(col?.subtitle.split(' • ')[0] || (isAlbum ? 'Album' : 'Playlist'));

  function playAll(shuffle: boolean) {
    if (!col?.tracks.length) return;
    if (player.shuffle !== shuffle) player.toggleShuffle();
    player.playList(col.tracks, shuffle ? Math.floor(Math.random() * col.tracks.length) : 0);
  }
</script>

<div class="collection">
  <HeroHeader {thumb} {label} title={title || ' '}>
    {#snippet meta()}
      {#if col}
        {#each col.artists as a, i}
          <button class="link strong" onclick={() => openArtist(a)}>{a.name}</button>{i < col.artists.length - 1 ? ',' : ''}
        {/each}
        {@const extra = [col.subtitle.split(' • ').slice(1).join(' • '), col.secondSubtitle].filter(Boolean)}
        {#each extra as part, i}<span>{col.artists.length || i > 0 ? '· ' : ''}{part}</span>{/each}
      {:else if seed}<span>{seed.subtitle}</span>{/if}
    {/snippet}
    <button class="btn btn-accent" disabled={!col?.tracks.length} onclick={() => playAll(false)}>
      <Play size={18} fill="currentColor" strokeWidth={0} /> Play
    </button>
    <button class="btn btn-ghost" disabled={!col?.tracks.length} onclick={() => playAll(true)}><Shuffle size={17} /> Shuffle</button>
  </HeroHeader>

  {#if col?.description}
    <button class="desc" class:expanded onclick={() => (expanded = !expanded)}>{col.description}</button>
  {/if}

  {#if error}
    <p class="muted">Couldn't open this: {error}</p>
  {:else if !col}
    <div class="sk">{#each Array(8) as _}<div class="skeleton row"></div>{/each}</div>
  {:else if !col.tracks.length}
    {#if !engine.loggedIn}
      <div class="needs"><SignInCard big /></div>
    {:else}
      <p class="muted">This one's empty.</p>
    {/if}
  {:else}
    <div class="tracks">
      {#each col.tracks as t, i}
        <TrackRow track={t} index={i + 1} showArt={!isAlbum} showAlbum={!isAlbum} onplay={() => player.playList(col!.tracks, i)} />
      {/each}
      <div bind:this={sentinel}></div>
    </div>
  {/if}
</div>

<style>
  .strong { font-weight: 700; color: #fff; }
  .btn:disabled { opacity: 0.5; pointer-events: none; }
  .desc {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-align: left;
    color: var(--text-2);
    font-size: 14.5px;
    line-height: 1.6;
    max-width: 820px;
    margin: -6px 0 26px;
  }
  .desc.expanded { -webkit-line-clamp: unset; line-clamp: unset; }
  .tracks { margin: 0 -14px; }
  .sk { display: flex; flex-direction: column; gap: 10px; }
  .sk .row { height: 54px; }
  .muted { color: var(--text-2); font-size: 16px; }
  .needs { margin-top: 10px; }
</style>
