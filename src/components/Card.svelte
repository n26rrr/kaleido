<script lang="ts">
  import { Play } from '@lucide/svelte';
  import type { Card } from '../lib/innertube/models';
  import { cardMenu, openMenu } from '../lib/menu.svelte';
  import { openCard, quickPlay } from '../lib/nav.svelte';
  import Artwork from './Artwork.svelte';

  let { card }: { card: Card } = $props();
  const round = $derived(card.kind === 'artist');
  const wide = $derived(card.kind === 'video');
</script>

<div
  class="card"
  class:round
  class:wide
  role="button"
  tabindex="0"
  onclick={() => openCard(card)}
  oncontextmenu={(e) => openMenu(e, cardMenu(card), card.title)}
  onkeydown={(e) => e.key === 'Enter' && openCard(card)}
>
  <div class="cover">
    <Artwork src={card.thumb} size={wide ? 640 : 420} {round} radius="var(--r-lg)" aspect={wide ? '16 / 9' : '1'} />
    {#if !round}
      <button
        class="play"
        aria-label="Play {card.title}"
        onclick={(e) => {
          e.stopPropagation();
          quickPlay(card);
        }}
      >
        <Play size={22} fill="currentColor" strokeWidth={0} />
      </button>
    {/if}
  </div>
  <div class="title">{card.title}</div>
  <div class="sub">{card.subtitle}</div>
</div>

<style>
  .card {
    flex: 0 0 auto;
    width: clamp(148px, 24cqi, 196px);
    padding: 10px;
    margin: -10px;
    border-radius: calc(var(--r-lg) + 10px);
    cursor: pointer;
    scroll-snap-align: start;
    transition: background 0.25s;
    outline-offset: -2px;
  }
  .card.wide { width: clamp(240px, 40cqi, 320px); }
  @container page (max-width: 700px) {
    .title { font-size: 14px; }
    .play { width: 44px; height: 44px; right: 10px; bottom: 10px; }
  }
  .card:hover { background: var(--surface); }
  .cover {
    position: relative;
    transition: transform 0.45s var(--spring), filter 0.3s;
    border-radius: var(--r-lg);
    box-shadow: 0 18px 40px -24px rgba(0, 0, 0, 0.9);
  }
  .round .cover { border-radius: 50%; }
  .card:hover .cover {
    transform: translateY(-6px) rotate(-0.6deg);
    box-shadow: 0 28px 44px -22px color-mix(in srgb, var(--accent) 70%, black);
  }
  .play {
    position: absolute;
    right: 12px;
    bottom: 12px;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    padding-left: 3px;
    background: var(--accent);
    color: var(--accent-ink);
    box-shadow: 0 10px 24px -6px rgba(0, 0, 0, 0.6);
    opacity: 0;
    transform: scale(0.6) translateY(8px);
    transition: opacity 0.2s, transform 0.35s var(--spring);
  }
  .card:hover .play, .play:focus-visible { opacity: 1; transform: none; }
  .play:hover { transform: scale(1.08) !important; }
  .title {
    margin-top: 12px;
    font-weight: 650;
    font-size: 15px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .round .title, .round .sub { text-align: center; }
  .sub {
    margin-top: 3px;
    color: var(--text-2);
    font-size: 13px;
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>
