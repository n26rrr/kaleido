<script lang="ts">
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import type { Shelf } from '../lib/innertube/models';
  import { calmCaps } from '../lib/util';
  import Card from './Card.svelte';
  import TrackGrid from './TrackGrid.svelte';

  let { shelf, index = 0 }: { shelf: Shelf; index?: number } = $props();
  let row = $state<HTMLDivElement>();
  const scroll = (dir: number) => row?.scrollBy({ left: dir * row.clientWidth * 0.85, behavior: 'smooth' });
  const tracksOnly = $derived(shelf.tracks.length > 0 && shelf.cards.length === 0);
</script>

<section class="shelf rise" style:animation-delay="{Math.min(index, 8) * 70}ms">
  <header>
    <div>
      {#if shelf.strapline}<div class="strap">{calmCaps(shelf.strapline)}</div>{/if}
      <h2>{calmCaps(shelf.title)}</h2>
    </div>
    {#if !tracksOnly && shelf.cards.length > 4}
      <div class="arrows">
        <button class="icon-btn" aria-label="Scroll left" onclick={() => scroll(-1)}><ChevronLeft size={20} /></button>
        <button class="icon-btn" aria-label="Scroll right" onclick={() => scroll(1)}><ChevronRight size={20} /></button>
      </div>
    {/if}
  </header>
  {#if tracksOnly}
    <TrackGrid tracks={shelf.tracks} />
  {:else}
    <div class="row" bind:this={row}>
      {#each shelf.cards as card}
        <Card {card} />
      {/each}
    </div>
  {/if}
</section>

<style>
  .shelf { margin-bottom: 44px; }
  header { display: flex; align-items: flex-end; justify-content: space-between; margin-bottom: 18px; }
  .strap {
    font-size: 14px;
    font-weight: 700;
    color: var(--accent-text);
    margin-bottom: 3px;
  }
  h2 { font-size: clamp(22px, 3.8cqi, 30px); font-weight: 700; }
  header > div { min-width: 0; }
  .arrows { display: flex; gap: 6px; flex: none; }
  .shelf { margin-bottom: clamp(30px, 5cqi, 44px); }
  .row {
    display: flex;
    gap: clamp(16px, 3cqi, 28px);
    overflow-x: auto;
    padding: 12px 10px 18px;
    margin: -12px -10px -18px;
    scroll-snap-type: x mandatory;
    scroll-padding: 10px;
    scrollbar-width: none;
  }
  .row::-webkit-scrollbar { display: none; }
</style>
