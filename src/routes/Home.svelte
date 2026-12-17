<script lang="ts">
  import { onDestroy } from 'svelte';
  import Shelf from '../components/Shelf.svelte';
  import Stretch from '../components/Stretch.svelte';
  import Surprise from '../components/Surprise.svelte';
  import { engine } from '../lib/engine.svelte';
  import { api } from '../lib/innertube/api';
  import type { Shelf as ShelfT } from '../lib/innertube/models';
  import { nav } from '../lib/nav.svelte';
  import { greeting } from '../lib/util';

  let shelves = $state<ShelfT[]>([]);
  let continuation = $state<string | undefined>();
  let error = $state('');
  let loading = $state(true);
  let loadingMore = false;
  let sentinel = $state<HTMLDivElement>();

  async function load() {
    loading = true;
    error = '';
    try {
      const feed = await api.home();
      shelves = feed.shelves;
      continuation = feed.continuation;
    } catch (e) {
      error = (e as Error).message;
    } finally {
      loading = false;
    }
  }

  async function more() {
    if (!continuation || loadingMore) return;
    loadingMore = true;
    try {
      const feed = await api.homeMore(continuation);
      shelves = [...shelves, ...feed.shelves];
      continuation = feed.continuation;
    } catch {
      continuation = undefined;
    } finally {
      loadingMore = false;
    }
  }

  $effect(() => {
    nav.epoch;
    load();
  });

  // Infinite scroll: fetch more shelves as the bottom comes into view.
  const io = new IntersectionObserver((e) => e[0]?.isIntersecting && more(), { rootMargin: '600px' });
  $effect(() => {
    if (sentinel) io.observe(sentinel);
    return () => sentinel && io.unobserve(sentinel);
  });
  onDestroy(() => io.disconnect());
</script>

<div class="home">
  <section class="hello rise">
    <div class="words">
    <h1><span class="tone"><Stretch text={greeting()} /></span></h1>
    <p>{engine.loggedIn ? 'Fresh picks, made from what you love.' : 'Dive in: trending sounds, moods and classics.'}</p>
    </div>
    <Surprise {shelves} />
  </section>

  {#if loading}
    {#each [0, 1, 2] as i}
      <div class="sk-shelf">
        <div class="skeleton sk-title"></div>
        <div class="sk-row">{#each [0, 1, 2, 3, 4, 5] as j}<div class="skeleton sk-card"></div>{/each}</div>
      </div>
    {/each}
  {:else if error}
    <div class="error">
      <h2>Couldn't load your feed</h2>
      <p>{error}</p>
      <button class="btn btn-accent" onclick={load}>Try again</button>
    </div>
  {:else}
    {#each shelves as shelf, i}
      <Shelf {shelf} index={i} />
    {/each}
    <div bind:this={sentinel} class="sentinel"></div>
  {/if}
</div>

<style>
  .hello { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px 24px; min-height: 232px; padding: clamp(6px, 2cqi, 18px) 0 clamp(24px, 4.5cqi, 40px); }
  h1 { font-size: clamp(36px, 7cqi, 76px); font-weight: 750; letter-spacing: -0.004em; line-height: 1; }
  p { color: var(--text-2); font-size: clamp(15px, 2.2cqi, 18px); margin: 14px 0 0; }
  .sk-shelf { margin-bottom: 44px; }
  .sk-title { width: 260px; height: 30px; margin-bottom: 18px; }
  .sk-row { display: flex; gap: 28px; overflow: hidden; }
  .sk-card { width: clamp(148px, 24cqi, 196px); height: 250px; flex: none; border-radius: var(--r-lg); }
  .error { padding: 40px 0; }
  .error h2 { font-size: 32px; font-weight: 800; }
  .error p { color: var(--text-2); margin: 10px 0 20px; }
  .sentinel { height: 1px; }
</style>
