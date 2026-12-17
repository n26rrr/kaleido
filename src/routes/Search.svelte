<script lang="ts">
  import Stretch from '../components/Stretch.svelte';
  import { History, Play, X } from '@lucide/svelte';
  import Artwork from '../components/Artwork.svelte';
  import Card from '../components/Card.svelte';
  import TrackRow from '../components/TrackRow.svelte';
  import { api } from '../lib/innertube/api';
  import type { SearchResults } from '../lib/innertube/models';
  import { cardMenu, openMenu } from '../lib/menu.svelte';
  import { nav, openCard, playTop } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';
  import { recent } from '../lib/recent.svelte';
  import { calmCaps } from '../lib/util';
  import type { Mood } from '../lib/innertube/models';

  let { q }: { q: string } = $props();

  let results = $state<SearchResults | null>(null);
  let loading = $state(false);
  let error = $state('');

  $effect(() => {
    const query = q;
    results = null;
    error = '';
    if (!query) return;
    loading = true;
    api
      .search(query)
      .then((r) => {
        if (query !== q) return;
        results = r;
      })
      .catch((e) => query === q && (error = (e as Error).message))
      .finally(() => query === q && (loading = false));
  });

  // With nothing typed: recent searches, and moods and genres to browse.
  let moods = $state.raw<{ title: string; moods: Mood[] }[] | null>(null);
  let moodsFailed = $state(false);
  $effect(() => {
    if (q || moods) return;
    api.moods().then((m) => (moods = m), () => (moodsFailed = true));
  });

  function again(query: string) {
    recent.add(query);
    nav.replace({ name: 'search', q: query });
  }

  const topLabel: Record<string, string> = { artist: 'Artist', album: 'Album', single: 'Single', playlist: 'Playlist', song: 'Song', video: 'Video', other: '' };
</script>

<div class="search">
  {#if !q}
    <section class="prompt rise">
      <h1><span class="tone"><Stretch text="Browse" /></span></h1>
    </section>
    {#if recent.list.length}
      <section class="sec rise">
        <div class="sechead"><h2>Recent searches</h2><button class="clear" onclick={() => recent.clear()}>Clear</button></div>
        <div class="chips">
          {#each recent.list as query}
            <span class="chip">
              <button class="go" onclick={() => again(query)}><History size={15} />{query}</button>
              <button class="forget" aria-label="Remove {query}" onclick={() => recent.remove(query)}><X size={14} /></button>
            </span>
          {/each}
        </div>
      </section>
    {/if}
    {#if moods}
      {#each moods as group, g}
        <section class="sec rise" style:animation-delay="{(g + 1) * 70}ms">
          <h2>{calmCaps(group.title)}</h2>
          <div class="tiles">
            {#each group.moods as m}
              <button class="tile" style:--stripe={m.color} onclick={() => nav.go({ name: 'mood', params: m.params, title: m.title })}>{m.title}</button>
            {/each}
          </div>
        </section>
      {/each}
    {:else if !moodsFailed}
      <div class="skeleton sk-head"></div>
      <div class="tiles">{#each Array(12) as _}<div class="skeleton sk-tile"></div>{/each}</div>
    {/if}
  {:else if loading && !results}
    <div class="sk-top">
      <div class="skeleton" style="height: 260px"></div>
      <div class="skeleton" style="height: 260px"></div>
    </div>
  {:else if error}
    <p class="muted">Search failed: {error}</p>
  {:else if results}
    {@const r = results}
    <div class="top rise">
      {#if r.top}
        {@const top = r.top}
        <div class="topcard" role="button" tabindex="0" onclick={() => openCard(top)} oncontextmenu={(e) => openMenu(e, cardMenu(top), top.title)} onkeydown={(e) => e.key === 'Enter' && openCard(top)}>
          <div class="tart" class:round={top.kind === 'artist'}>
            <Artwork src={top.thumb} size={400} round={top.kind === 'artist'} radius="var(--r-lg)" />
          </div>
          <div class="tlabel">Top result · {topLabel[top.kind]}</div>
          <div class="ttitle">{top.title}</div>
          <div class="tsub">{top.subtitle}</div>
          <button class="tplay" aria-label="Play" onclick={(e) => { e.stopPropagation(); playTop(top); }}>
            <Play size={24} fill="currentColor" strokeWidth={0} />
          </button>
        </div>
      {/if}
      {#if r.songs.length}
        <div class="songs">
          <h2>Songs</h2>
          {#each r.songs.slice(0, 5) as t}
            <TrackRow track={t} onplay={() => player.playRadio(t)} />
          {/each}
        </div>
      {/if}
    </div>

    {#each [{ title: 'Albums', cards: r.albums }, { title: 'Artists', cards: r.artists }, { title: 'Playlists', cards: r.playlists }] as sec}
      {#if sec.cards.length}
        <section class="sec rise">
          <h2>{sec.title}</h2>
          <div class="row">{#each sec.cards as card}<Card {card} />{/each}</div>
        </section>
      {/if}
    {/each}

    {#if r.videos.length}
      <section class="sec rise">
        <h2>Videos</h2>
        <div class="row">
          {#each r.videos as v}
            <Card card={{ kind: 'video', title: v.title, subtitle: v.artists.map((a) => a.name).join(', '), thumb: v.thumb, track: v }} />
          {/each}
        </div>
      </section>
    {/if}

    {#if !r.top && !r.songs.length && !r.albums.length && !r.artists.length}
      <p class="muted">No results for “{q}”.</p>
    {/if}
  {/if}
</div>

<style>
  .prompt { padding: clamp(16px, 4cqi, 40px) 0; }
  .prompt { padding-bottom: clamp(20px, 4cqi, 36px); }
  .prompt h1 { font-size: clamp(36px, 7cqi, 76px); font-weight: 750; letter-spacing: -0.004em; line-height: 1; }
  .sechead { display: flex; align-items: baseline; gap: 14px; margin-bottom: 14px; }
  .sechead h2 { margin-bottom: 0; }
  .clear { font-size: 14px; font-weight: 600; color: var(--accent-text); padding: 4px 10px; border-radius: var(--r-pill); }
  .clear:hover { background: var(--surface-hover); }
  .chips { display: flex; flex-wrap: wrap; gap: 10px; }
  .chip { display: inline-flex; align-items: center; height: 40px; border-radius: var(--r-pill); background: var(--surface-hover); transition: background 0.15s; }
  .chip:hover { background: var(--tonal); }
  .chip .go { display: inline-flex; align-items: center; gap: 8px; height: 100%; padding: 0 4px 0 14px; font-size: 14.5px; font-weight: 600; }
  .chip .go :global(svg) { color: var(--text-2); }
  .chip .forget { display: grid; place-items: center; width: 30px; height: 30px; margin-right: 5px; border-radius: 50%; color: var(--text-2); }
  .chip .forget:hover { background: var(--surface-hover); color: var(--text); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr)); gap: 12px; }
  .tile {
    position: relative; height: 68px; padding: 0 16px 0 26px; overflow: hidden; text-align: left;
    border-radius: min(var(--r-item), 18px); background: var(--surface-hover);
    font-family: var(--font-display); font-size: 19px; font-weight: 750; line-height: 1.05;
    transition: background 0.2s, border-radius 0.35s var(--spring);
  }
  .tile::before {
    content: ''; position: absolute; left: 10px; top: 14px; bottom: 14px; width: 5px;
    border-radius: 3px; background: var(--stripe); transition: top 0.35s var(--spring), bottom 0.35s var(--spring);
  }
  .tile:hover { background: var(--tonal); border-radius: min(var(--r-pill), 34px); }
  .tile:hover::before { top: 10px; bottom: 10px; }
  .sk-head { width: 240px; height: 30px; margin-bottom: 14px; }
  .sk-tile { height: 68px; border-radius: min(var(--r-item), 18px); }
  .muted { color: var(--text-2); font-size: 16px; padding: 30px 0; }
  .sk-top { display: grid; grid-template-columns: 1fr 1.4fr; gap: 28px; }
  .top { display: grid; grid-template-columns: minmax(300px, 1fr) minmax(0, 1.5fr); gap: 28px; margin: 6px 0 44px; }
  .topcard {
    position: relative;
    padding: 26px;
    border-radius: var(--r-xl);
    background: var(--tonal);
    cursor: pointer;
    overflow: hidden;
    transition: background 0.2s;
  }
  .topcard:hover { background: var(--tonal-hover); }
  .tart { width: 132px; border-radius: var(--r-lg); }
  .tart.round { border-radius: 50%; }
  .tlabel { margin-top: 22px; font-size: 14px; font-weight: 700; color: var(--accent-text); }
  .ttitle { font-weight: 750; letter-spacing: -0.004em; line-height: 1.08; margin-top: 4px; }
  .tsub { color: var(--text-2); margin-top: 8px; font-size: 14px; }
  .tplay {
    position: absolute; right: 22px; bottom: 22px; width: 60px; height: 60px; border-radius: min(var(--r-item), 20px);
    display: grid; place-items: center; background: var(--accent); color: var(--accent-ink);
    transition: border-radius .3s var(--spring);
  }
  .tplay:hover { border-radius: min(var(--r-pill), 30px); }
  .songs h2, .sec h2 { font-size: 30px; font-weight: 750; margin-bottom: 14px; }
  .sec { margin-bottom: 44px; }
  .row { display: flex; gap: clamp(16px, 3cqi, 28px); overflow-x: auto; padding: 12px 10px 18px; margin: -12px -10px -18px; scrollbar-width: none; }
  .row::-webkit-scrollbar { display: none; }
  .songs h2, .sec h2 { font-size: clamp(22px, 3.8cqi, 30px); }
  .ttitle { font-size: clamp(28px, 4.4cqi, 40px); overflow-wrap: break-word; }
  /* Narrow: top result above the song list. */
  @container page (max-width: 760px) {
    .top, .sk-top { grid-template-columns: minmax(0, 1fr); }
    .topcard { padding: 20px; }
    .tart { width: 104px; }
    .tplay { width: 52px; height: 52px; right: 18px; bottom: 18px; }
  }
</style>
