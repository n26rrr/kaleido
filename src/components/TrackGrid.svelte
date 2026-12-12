<script lang="ts">
  import { Play } from '@lucide/svelte';
  import type { Track } from '../lib/innertube/models';
  import { openMenu, trackMenu } from '../lib/menu.svelte';
  import { artistNames } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';
  import Artwork from './Artwork.svelte';
  import EqBars from './EqBars.svelte';

  /** "Quick picks" style: a horizontally scrolling grid of compact song tiles. */
  let { tracks }: { tracks: Track[] } = $props();
</script>

<div class="grid">
  {#each tracks as t}
    {@const active = player.current?.videoId === t.videoId}
    <button class="tile" class:active onclick={() => player.playRadio(t)} oncontextmenu={(e) => openMenu(e, trackMenu(t, () => player.playRadio(t)), t.title)}>
      <div class="art">
        <Artwork src={t.thumb} size={120} radius="min(12px, var(--r-item))" />
        <span class="ov">{#if active}<EqBars playing={player.playing} />{:else}<Play size={18} fill="currentColor" strokeWidth={0} />{/if}</span>
      </div>
      <div class="meta">
        <div class="title">{t.title}</div>
        <div class="sub">{artistNames(t)}</div>
      </div>
    </button>
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(4, auto);
    grid-auto-columns: clamp(250px, 44cqi, 360px);
    gap: 6px 18px;
    overflow-x: auto;
    padding-bottom: 8px;
    scroll-snap-type: x mandatory;
  }
  .tile {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 8px;
    border-radius: var(--r-md);
    text-align: left;
    scroll-snap-align: start;
    transition: background 0.15s;
    min-width: 0;
  }
  .tile:hover { background: var(--surface-hover); }
  .tile.active { background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .art { position: relative; width: 52px; flex: none; }
  .ov {
    position: absolute; inset: 0; display: grid; place-items: center;
    background: rgba(0, 0, 0, 0.45); border-radius: min(12px, var(--r-item)); opacity: 0; transition: opacity 0.15s; color: #fff;
  }
  .tile:hover .ov, .active .ov { opacity: 1; }
  .meta { min-width: 0; }
  .title { font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .active .title { color: var(--accent-text); }
  .sub { color: var(--text-2); font-size: 13px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
