<script lang="ts">
  import { SkipForward } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import { openSkip } from '../lib/dialog.svelte';
  import { player } from '../lib/player/player.svelte';
  import { fmtTime } from '../lib/util';
  import Slider from './Slider.svelte';

  /** Smooth progress: interpolated every frame; drag previews, release seeks. */
  let { under = false, resting = false, onskip = openSkip }: { /** Times below the line instead of beside it. */ under?: boolean; /** Something covers it: no need to animate. */ resting?: boolean; /** What Skip ad does. */ onskip?: () => unknown } = $props();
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
      <button class="skip" title="Shows YouTube's player so you can press its Skip button" onclick={() => onskip()}>Skip ad <SkipForward size={11} fill="currentColor" /></button>
    {:else}
      <span class="t">{player.ad.d ? fmtTime(Math.max(0, player.ad.d - player.ad.t)) : ''}</span>
    {/if}
  </div>
{:else}
  <div class="progress" class:under>
    <span class="t">{fmtTime(shown)}</span>
    <Slider
      label="Seek"
      value={shown}
      max={player.duration || 1}
      wave
      moving={player.playing && !player.buffering && dragging === null && !resting}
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
  .progress { display: flex; align-items: center; gap: 10px; width: 100%; height: 24px; }
  .under { height: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 0; }
  .under > :global(.slider) { grid-column: 1 / -1; grid-row: 1; }
  .under .t { min-width: 0; text-align: left; font-size: 13px; }
  .under .t:last-child { text-align: right; }
  .t { font-size: 12px; font-weight: 500; color: var(--text-2); font-variant-numeric: tabular-nums; min-width: 40px; text-align: center; }
  .badge {
    min-width: 40px; text-align: center; font-size: 12px; font-weight: 700;
    padding: 2px 0; border-radius: min(8px, var(--r-item)); background: #ffc533; color: #1a1400;
  }
  .skip {
    display: inline-flex; align-items: center; gap: 5px; height: 24px; margin: -3px 0; padding: 0 11px; border-radius: var(--r-pill);
    font-size: 12px; font-weight: 750; white-space: nowrap; background: #ffc533; color: #1a1400;
  }
  .skip:hover { filter: brightness(1.1); }
  .adtrack { flex: 1; height: 8px; border-radius: min(8px, var(--r-item)); background: rgb(255 197 51 / 0.22); overflow: hidden; }
  .adfill { height: 100%; background: #ffc533; transition: width 0.25s linear; }
</style>
