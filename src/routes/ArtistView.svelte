<script lang="ts">
  import { Play, Radio } from '@lucide/svelte';
  import Shelf from '../components/Shelf.svelte';
  import TrackRow from '../components/TrackRow.svelte';
  import { api } from '../lib/innertube/api';
  import type { ArtistPage, Card } from '../lib/innertube/models';
  import { sized } from '../lib/innertube/parse';
  import { player } from '../lib/player/player.svelte';
  import { css, DEFAULT_PALETTE, extractPalette, type Palette } from '../lib/theme/palette';

  let { id, seed }: { id: string; seed?: Card } = $props();

  let artist = $state<ArtistPage | null>(null);
  let error = $state('');
  let pal = $state<Palette>(DEFAULT_PALETTE);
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
        extractPalette(sized(a.thumb, 200)).then((p) => (pal = p));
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

<div class="artist" style:--a1={css(pal.accent)} style:--a2={css(pal.second)} style:--a3={css(pal.deep)}>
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
  .banner {
    position: relative;
    height: clamp(250px, 52vh, 520px);
    margin: calc(-1 * var(--topbar-h)) calc(-1 * var(--gutter)) 36px;
    display: flex;
    align-items: flex-end;
    overflow: hidden;
    isolation: isolate;
  }
  .banner::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -3;
    background: linear-gradient(135deg, var(--a1), var(--a3));
    mask-image: linear-gradient(180deg, #000 50%, transparent);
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
    transform: scale(1.06);
    transition: opacity 0.8s var(--ease), transform 1.6s var(--ease);
    mask-image: linear-gradient(180deg, #000 45%, transparent 98%);
  }
  img.loaded { opacity: 1; transform: none; }
  .tint {
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
      linear-gradient(180deg, rgba(0, 0, 0, 0.1) 0%, transparent 35%, color-mix(in srgb, var(--a3) 45%, transparent) 75%, transparent 100%),
      linear-gradient(90deg, color-mix(in srgb, var(--a1) 45%, transparent), transparent 60%);
    mask-image: linear-gradient(180deg, #000 60%, transparent);
  }
  /* Light themes: the photo keeps its edge (white text sits on it) and fades to
     paper only at the top, behind the search box and window buttons. */
  :global([data-scheme='light']) .banner :is(img, .tint), :global([data-scheme='light']) .banner::before { mask-image: none; }
  :global([data-scheme='light']) .tint {
    background: linear-gradient(180deg, color-mix(in srgb, var(--bg) 82%, transparent), transparent 130px, rgba(0, 0, 0, 0.12) 45%, rgba(0, 0, 0, 0.66));
  }
  .text { padding: 0 var(--gutter) 30px; animation: rise 0.7s var(--ease) both; }
  h1, .aud { color: #fff; }
  .aud { font-size: 13px; font-weight: 750; letter-spacing: 0.14em; text-transform: uppercase; }
  h1 { font-weight: 800; line-height: 0.88; letter-spacing: -0.05em; margin: 10px 0 24px; text-shadow: 0 10px 50px rgba(0, 0, 0, 0.35); }
  h1 { overflow-wrap: break-word; }
  h1.xl { font-size: clamp(48px, 11cqi, 156px); }
  h1.l { font-size: clamp(40px, 8cqi, 112px); }
  h1.m { font-size: clamp(32px, 5.6cqi, 76px); }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; }
  .btn:disabled { opacity: 0.5; pointer-events: none; }
  h2 { font-size: clamp(22px, 3.8cqi, 30px); font-weight: 750; margin-bottom: 14px; }
  @container page (max-width: 760px) { h1 { margin: 6px 0 16px; } .text { padding-bottom: 20px; } }
  .top { margin-bottom: 44px; }
  .list { margin: 0 -14px; }
  .about p { color: var(--text-2); font-size: 15px; line-height: 1.7; max-width: 820px; white-space: pre-line; user-select: text; }
  .about { margin-bottom: 40px; }
  .sk { display: flex; flex-direction: column; gap: 10px; }
  .sk .row { height: 54px; }
  .muted { color: var(--text-2); }
</style>
