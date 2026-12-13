<script lang="ts">
  import { LoaderCircle } from '@lucide/svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { onDestroy } from 'svelte';

  /**
   * The space for YouTube's cookie page or ad player. Like a music video, that is a separate
   * page which Rust lays over this box, so nothing of ours can be drawn on top of it.
   * Rust also takes it away again: when the choice is made, the ad ends or `hideAd` is called.
   */
  let slot = $state<HTMLDivElement>();
  let last = '';
  let shown = '';
  let raf = 0;

  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!slot) return;
    const r = slot.getBoundingClientRect();
    const k = devicePixelRatio; // Windows wants real pixels
    const rect = { x: r.x * k, y: r.y * k, w: r.width * k, h: r.height * k, radius: parseFloat(getComputedStyle(slot).borderTopLeftRadius) * k || 0 };
    const key = JSON.stringify(rect);
    // Once it has held still for a frame.
    if (key === last && key !== shown && r.width > 10 && r.height > 10) {
      shown = key;
      void invoke('engine_place', { slot: rect });
    }
    last = key;
  };
  raf = requestAnimationFrame(loop);
  onDestroy(() => cancelAnimationFrame(raf));
</script>

<div class="slot" bind:this={slot}><LoaderCircle size={30} class="spin" /></div>

<style>
  .slot { width: 100%; height: 100%; display: grid; place-items: center; border-radius: min(18px, var(--r-item)); background: var(--surface); color: var(--text-3); }
</style>
