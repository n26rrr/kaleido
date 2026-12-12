<script lang="ts">
  import { onDestroy } from 'svelte';
  import { showAd } from '../lib/engine.svelte';
  import { player } from '../lib/player/player.svelte';
  import { fmtTime } from '../lib/util';
  import Slider from './Slider.svelte';

  /** Smooth progress: interpolated every frame; drag previews, release seeks. */
  let pos = $state(0);
  let dragging = $state<number | null>(null);
  let raf = 0;
  const loop = () => {
    pos = player.position();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  onDestroy(() => cancelAnimationFrame(raf));

  const shown = $derived(dragging ?? pos);
  const adPct = $derived(player.ad && player.ad.d ? Math.min(100, (player.ad.t / player.ad.d) * 100) : 0);
</script>

{#if player.ad}
  <div class="progress ad" title="YouTube is playing an ad. Your song starts right after. (YouTube Music Premium removes ads.)">
    <span class="badge">Ad</span>
    <div class="adtrack"><div class="adfill" style:width="{adPct}%"></div></div>
    {#if player.ad.skippable}
      <button class="skip" title="Opens YouTube's player so you can press its Skip button" onclick={() => showAd()}>Skip ad…</button>
    {:else}
      <span class="t">{player.ad.d ? fmtTime(Math.max(0, player.ad.d - player.ad.t)) : ''}</span>
    {/if}
  </div>
{:else}
  <div class="progress">
    <span class="t">{fmtTime(shown)}</span>
    <Slider
      label="Seek"
      value={shown}
      max={player.duration || 1}
      oninput={(v) => (dragging = v)}
      onchange={(v) => {
        player.seek(v);
        dragging = null;
      }}
    />
    <span class="t">{fmtTime(player.duration)}</span>
  </div>
{/if}

<style>
  .progress { display: flex; align-items: center; gap: 12px; width: 100%; height: 18px; }
  .t { font-size: 12px; color: var(--text-3); font-variant-numeric: tabular-nums; min-width: 40px; text-align: center; }
  .badge {
    min-width: 40px; text-align: center; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
    padding: 2px 0; border-radius: 6px; background: #f5c542; color: #1a1400;
  }
  .adtrack { flex: 1; height: 5px; border-radius: 5px; background: rgba(255, 255, 255, 0.16); overflow: hidden; }
  .adfill { height: 100%; background: #f5c542; transition: width 0.25s linear; }
  .skip {
    font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; white-space: nowrap;
    background: rgba(255, 255, 255, 0.92); color: #0b0b12;
  }
  .skip:hover { background: #fff; }
</style>
