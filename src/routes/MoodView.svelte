<script lang="ts">
  import Shelf from '../components/Shelf.svelte';
  import Stretch from '../components/Stretch.svelte';
  import { api } from '../lib/innertube/api';
  import type { MoodPage } from '../lib/innertube/models';
  import { nav } from '../lib/nav.svelte';

  /** A mood or genre from the Search page: YouTube's playlists for it. */
  let { params, title }: { params: string; title: string } = $props();

  let page = $state<MoodPage | null>(null);
  let error = $state('');

  async function load() {
    error = '';
    try {
      page = await api.mood(params);
    } catch (e) {
      error = (e as Error).message;
    }
  }

  $effect(() => {
    nav.epoch;
    load();
  });
</script>

<div class="mood">
  <section class="hello rise">
    <h1><span class="tone"><Stretch text={page?.title || title} /></span></h1>
  </section>

  {#if error}
    <div class="error">
      <h2>Couldn't load {title}</h2>
      <p>{error}</p>
      <button class="btn btn-accent" onclick={load}>Try again</button>
    </div>
  {:else if !page}
    {#each [0, 1, 2] as i}
      <div class="sk-shelf">
        <div class="skeleton sk-title"></div>
        <div class="sk-row">{#each [0, 1, 2, 3, 4, 5] as j}<div class="skeleton sk-card"></div>{/each}</div>
      </div>
    {/each}
  {:else}
    {#each page.shelves as shelf, i}
      <Shelf {shelf} index={i} />
    {/each}
  {/if}
</div>

<style>
  .hello { padding: clamp(6px, 2cqi, 18px) 0 clamp(24px, 4.5cqi, 40px); }
  h1 { font-size: clamp(36px, 7cqi, 76px); font-weight: 750; letter-spacing: -0.004em; line-height: 1; }
  .sk-shelf { margin-bottom: 44px; }
  .sk-title { width: 260px; height: 30px; margin-bottom: 18px; }
  .sk-row { display: flex; gap: 28px; overflow: hidden; }
  .sk-card { width: clamp(148px, 24cqi, 196px); height: 250px; flex: none; border-radius: var(--r-lg); }
  .error { padding: 40px 0; }
  .error h2 { font-size: 32px; font-weight: 800; }
  .error p { color: var(--text-2); margin: 8px 0 18px; }
</style>
