<script lang="ts">
  import { fly } from 'svelte/transition';
  import { player } from '../lib/player/player.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { ui } from '../lib/ui.svelte';

  // Nothing can be drawn over a music video: use the strip under it.
  const low = $derived(ui.nowPlaying && player.video === 'on');
</script>

<div class="toasts" class:low class:ad={player.ad && !ui.nowPlaying} aria-live="polite">
  {#each toasts as t (t.id)}
    <div class="toast" transition:fly={{ y: 16, duration: 280 }}>{t.text}</div>
  {/each}
</div>

<style>
  .toasts {
    position: absolute;
    left: 50%;
    bottom: calc(var(--player-h) + 34px);
    transform: translateX(-50%);
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
    pointer-events: none;
  }
  .ad { bottom: calc(var(--player-h) + 106px); }
  .low { bottom: 24px; }
  .toast {
    padding: 11px 18px;
    border-radius: var(--r-pill);
    background: var(--knob);
    color: var(--knob-ink);
    font-weight: 600;
    box-shadow: 0 14px 40px -12px rgba(0, 0, 0, 0.7);
  }
</style>
