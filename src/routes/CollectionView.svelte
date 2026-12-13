<script lang="ts">
  import { Play, Shuffle, Trash2 } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import HeroHeader from '../components/HeroHeader.svelte';
  import ListTools from '../components/ListTools.svelte';
  import SignInCard from '../components/SignInCard.svelte';
  import TrackRow from '../components/TrackRow.svelte';
  import { openDialog } from '../lib/dialog.svelte';
  import { engine } from '../lib/engine.svelte';
  import { api } from '../lib/innertube/api';
  import type { Card, Collection, Track } from '../lib/innertube/models';
  import { openArtist } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';
  import { playlists } from '../lib/playlists.svelte';
  import { settings } from '../lib/settings.svelte';
  import { toast } from '../lib/toast.svelte';
  import { arrange, NO_SORT, SORTS, type SortKey } from '../lib/tracklist';

  let { id, seed }: { id: string; seed?: Card } = $props();

  let col = $state<Collection | null>(null);
  let error = $state('');
  let expanded = $state(false);
  let loadingMore: Promise<void> | null = null;
  let query = $state('');
  let sentinel = $state<HTMLDivElement>();

  $effect(() => {
    const cid = id;
    col = null;
    error = '';
    expanded = false;
    query = '';
    api
      .collection(cid)
      .then((c) => cid === id && (col = c))
      .catch((e) => (error = (e as Error).message));
  });

  function more(): Promise<void> {
    loadingMore ??= page().finally(() => (loadingMore = null));
    return loadingMore;
  }
  async function page() {
    const token = col?.continuation;
    const cid = id;
    if (!col || !token) return;
    const r = await api.collectionMore(token).catch(() => ({ tracks: [], continuation: undefined }));
    if (cid === id && col) col = { ...col, tracks: [...col.tracks, ...r.tracks], continuation: r.continuation };
  }

  // Long playlists arrive a page at a time. Sorting and searching need all of it.
  async function loadAll() {
    const cid = id;
    while (cid === id && col?.continuation) await more();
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

  const sort = $derived(settings.sorts[id] ?? NO_SORT);
  const arranged = $derived(!isAlbum && (!!query.trim() || sort.key !== 'default' || sort.desc));
  const shown = $derived(col ? (arranged ? arrange(col.tracks, query, sort) : col.tracks) : []);
  $effect(() => {
    if (arranged && col?.continuation) void loadAll();
  });
  const status = $derived.by(() => {
    if (!col || !arranged) return '';
    if (col.continuation) return `Loading the rest… ${col.tracks.length} songs so far`;
    return query.trim() ? `${shown.length} of ${col.tracks.length} songs` : '';
  });

  function setSort(key: string, desc: boolean) {
    const sorts = { ...settings.sorts };
    if (key === 'default' && !desc) delete sorts[id];
    else sorts[id] = { key: key as SortKey, desc };
    settings.sorts = sorts;
  }

  /** Plays the list the way it's shown: sorted, and only the matches while searching. */
  function play(start: number) {
    const queued = shown.length;
    void player.playList(shown, start);
    if (!col?.continuation) return;
    // A long playlist that's still loading: start now, queue the rest when it's here.
    const list = player.listId;
    const cid = id;
    void loadAll().then(() => {
      if (cid === id && player.listId === list) player.append(shown.slice(queued));
    });
  }

  async function remove(t: Track) {
    const cid = id;
    if (!col) return;
    const at = col.tracks.indexOf(t);
    col = { ...col, tracks: col.tracks.filter((x) => x !== t) };
    try {
      await playlists.remove(cid, t);
      toast(`Removed “${t.title}”`);
      // The heading counts the songs too; YouTube needs a moment for that.
      setTimeout(async () => {
        const c = cid === id && (await api.collection(cid).catch(() => null));
        if (c && cid === id && col) col = { ...col, subtitle: c.subtitle, secondSubtitle: c.secondSubtitle, thumb: c.thumb };
      }, 2500);
    } catch {
      if (cid === id && col) col = { ...col, tracks: [...col.tracks.slice(0, at), t, ...col.tracks.slice(at)] };
      toast(`Couldn't remove “${t.title}”. Try again`);
    }
  }

  async function playAll(shuffle: boolean) {
    if (!shown.length) return;
    if (arranged || shuffle) await loadAll();
    if (player.shuffle !== shuffle) player.toggleShuffle();
    play(shuffle ? Math.floor(Math.random() * shown.length) : 0);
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
    {#if col?.own}
      <button class="btn btn-ghost" onclick={() => openDialog({ kind: 'delete', id, title })}><Trash2 size={17} /> Delete</button>
    {/if}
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
      <p class="muted">{col.own ? 'Nothing in here yet. Right-click any song and choose “Add to playlist…”.' : "This one's empty."}</p>
    {/if}
  {:else}
    {#if !isAlbum}
      <ListTools bind:query sortKey={sort.key} desc={sort.desc} options={SORTS} {status} placeholder="Search this playlist" onsort={setSort} />
    {/if}
    <div class="tracks">
      {#each shown as t, i}
        <TrackRow track={t} index={i + 1} showArt={!isAlbum} showAlbum={!isAlbum} onplay={() => play(i)}
          remove={col.own && t.setVideoId ? { label: 'Remove from this playlist', run: () => remove(t) } : undefined} />
      {:else}
        <p class="muted nomatch">{col.continuation ? 'Looking through the rest of the playlist…' : `Nothing here matches “${query}”.`}</p>
      {/each}
      <div bind:this={sentinel}></div>
    </div>
  {/if}
</div>

<style>
  .strong { font-weight: 700; color: var(--text); }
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
  .sk { display: flex; flex-direction: column; gap: 10px; }
  .sk .row { height: 54px; }
  .muted { color: var(--text-2); font-size: 16px; }
  .needs { margin-top: 10px; }
  .nomatch { padding: 18px 14px; }
</style>
