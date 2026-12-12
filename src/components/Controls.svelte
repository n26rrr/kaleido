<script lang="ts">
  import { LoaderCircle, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from '@lucide/svelte';
  import { player } from '../lib/player/player.svelte';

  let { big = false }: { big?: boolean } = $props();
  const s = $derived(big ? 1.25 : 1);
</script>

<div class="controls" class:big>
  <button class="icon-btn" class:on={player.shuffle} aria-label="Shuffle" title="Shuffle" onclick={() => player.toggleShuffle()}>
    <Shuffle size={18 * s} />
  </button>
  <button class="icon-btn" aria-label="Previous" title="Previous" disabled={!player.current} onclick={() => player.prev()}>
    <SkipBack size={21 * s} fill="currentColor" />
  </button>
  <button class="pp" aria-label={player.playing ? 'Pause' : 'Play'} disabled={!player.current} onclick={() => player.toggle()}>
    {#if player.buffering && player.playing}
      <LoaderCircle size={24 * s} class="spin" />
    {:else if player.playing}
      <Pause size={24 * s} fill="currentColor" strokeWidth={0} />
    {:else}
      <Play size={24 * s} fill="currentColor" strokeWidth={0} style="margin-left:3px" />
    {/if}
  </button>
  <button class="icon-btn" aria-label="Next" title="Next" disabled={!player.current} onclick={() => player.next()}>
    <SkipForward size={21 * s} fill="currentColor" />
  </button>
  <button class="icon-btn" class:on={player.repeat !== 'off'} aria-label="Repeat: {player.repeat}" title="Repeat: {player.repeat}" onclick={() => player.cycleRepeat()}>
    {#if player.repeat === 'one'}<Repeat1 size={18 * s} />{:else}<Repeat size={18 * s} />{/if}
  </button>
</div>

<style>
  .controls { display: flex; align-items: center; justify-content: center; gap: 10px; }
  .big { gap: 22px; }
  .big .icon-btn { width: 48px; height: 48px; }
  .pp {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--knob);
    color: var(--knob-ink);
    box-shadow: 0 8px 26px -8px color-mix(in srgb, var(--accent) 80%, black);
    transition: transform 0.25s var(--spring), background 0.3s;
  }
  .big .pp { width: 72px; height: 72px; }
  .pp:hover { transform: scale(1.07); }
  .pp:active { transform: scale(0.94); }
  .pp:disabled { opacity: 0.4; pointer-events: none; }
  @media (max-width: 760px) { .controls:not(.big) { gap: 4px; } }
  @media (max-height: 680px) { .controls:not(.big) .pp { width: 40px; height: 40px; } }
  :global(.spin) { animation: spin 0.9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
