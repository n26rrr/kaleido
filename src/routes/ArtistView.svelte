<script lang="ts">
  import { Play, Radio } from '@lucide/svelte';
  import Shelf from '../components/Shelf.svelte';
  import TrackRow from '../components/TrackRow.svelte';
  import { api } from '../lib/innertube/api';
  import type { ArtistPage, Card } from '../lib/innertube/models';
  import { sized } from '../lib/innertube/parse';
  import { player } from '../lib/player/player.svelte';

  let { id, seed }: { id: string; seed?: Card } = $props();

  let artist = $state<ArtistPage | null>(null);
  let error = $state('');
  let loaded = $state(false);

  $effect(() => {
    const aid = id;
    artist = null;
    error = '';
    loaded = false;
    api
      .artist(aid)
      .then((a) => {
        if (aid !== id) return;
        artist = a;
      })
      .catch((e) => (error = (e as Error).message));
  });

  const name = $derived(artist?.name || seed?.title || '');
  const banner = $derived(artist?.thumb || seed?.thumb || '');
  const nameSize = $derived(name.length > 22 ? 'm' : name.length > 12 ? 'l' : 'xl');

  function radio() {
    const r = artist?.radio;
    if (r?.playlistId) player.playPlaylistId(r.playlistId, r.videoId);
    else if (artist?.topSongs[0]) player.playRadio(artist.topSongs[0]);
  }
</script>

<div class="artist">
  <header class="banner on-dark">
    {#if banner}
      <img src={sized(banner, 1400)} alt="" class:loaded onload={() => (loaded = true)} draggable="false" />
    {/if}
    <div class="tint"></div>
    <div class="text">
      {#if artist?.audience}<div class="aud">{artist.audience}</div>{/if}
      <h1 class={nameSize}>{name}</h1>
      <div class="actions">
        <button class="btn btn-accent" disabled={!artist?.topSongs.length} onclick={() => artist && player.playList(artist.topSongs)}>
          <Play size={18} fill="currentColor" strokeWidth={0} /> Play
        </button>
        <button class="btn btn-ghost" disabled={!artist} onclick={radio}><Radio size={17} /> Radio</button>
      </div>
    </div>
  </header>

  {#if error}
    <p class="muted">Couldn't load this artist: {error}</p>
  {:else if !artist}
    <div class="sk">{#each Array(5) as _}<div class="skeleton row"></div>{/each}</div>
  {:else}
    {#if artist.topSongs.length}
      <section class="top rise">
        <h2>Top songs</h2>
        <div class="list">
          {#each artist.topSongs as t, i}
            <TrackRow track={t} index={i + 1} showAlbum onplay={() => player.playList(artist!.topSongs, i)} />
          {/each}
        </div>
      </section>
    {/if}
    {#each artist.shelves as shelf, i}
      <Shelf {shelf} index={i} />
    {/each}
    {#if artist.description}
      <section class="about rise">
        <h2>About</h2>
        <p>{artist.description}</p>
      </section>
    {/if}
  {/if}
</div>

<style>
  /* The photo in one rounded container; the shade at its foot keeps the name readable on any picture. */
  .banner {
    position: relative;
    height: clamp(230px, 46vh, 460px);
    margin: 6px 0 32px;
    display: flex;
    align-items: flex-end;
    overflow: hidden;
    isolation: isolate;
    border-radius: min(calc(var(--r-xl) + 8px), var(--r-panel) * 1.6);
    background: var(--tonal);
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 25%;
    z-index: -2;
    opacity: 0;
    transform: scale(1.04);
    transition: opacity 0.8s var(--ease), transform 1.6s var(--ease);
  }
  img.loaded { opacity: 1; transform: none; }
  .tint { position: absolute; inset: 0; z-index: -1; background: linear-gradient(180deg, transparent 25%, rgba(0, 0, 0, 0.72)); }
  .text { padding: 0 clamp(20px, 3cqi, 34px) clamp(20px, 3cqi, 32px); animation: rise 0.7s var(--ease) both; }
  h1, .aud { color: #fff; }
  .aud { font-size: 15px; font-weight: 700; }
  h1 { font-weight: 750; line-height: 0.98; letter-spacing: -0.004em; margin: 6px 0 20px; }
  h1 { overflow-wrap: break-word; }
  h1.xl { font-size: clamp(44px, 9.5cqi, 124px); }
  h1.l { font-size: clamp(38px, 7cqi, 92px); }
  h1.m { font-size: clamp(30px, 5cqi, 62px); }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .banner .btn-ghost { background: rgba(0, 0, 0, 0.5); color: #fff; }
  .banner .btn-ghost:hover { background: rgba(0, 0, 0, 0.7); }
  .btn:disabled { opacity: 0.5; pointer-events: none; }
  h2 { font-size: clamp(22px, 3.8cqi, 30px); font-weight: 750; margin-bottom: 14px; }
  @container page (max-width: 760px) { h1 { margin: 6px 0 16px; } }
  .top { margin-bottom: 44px; }
  .about p { color: var(--text-2); font-size: 15px; line-height: 1.7; max-width: 820px; white-space: pre-line; user-select: text; }
  .about { margin-bottom: 40px; }
  .sk { display: flex; flex-direction: column; gap: 10px; }
  .sk .row { height: 54px; }
  .muted { color: var(--text-2); }
</style>
