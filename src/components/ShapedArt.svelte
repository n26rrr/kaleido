<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { settings } from '../lib/settings.svelte';
  import type { ShapeName } from '../lib/shapes';
  import Artwork from './Artwork.svelte';

  /**
   * A cover that comes alive: a plain square at rest, and while `alive` a shape whose edge
   * slowly turns. The picture itself stays upright, because it turns the other way.
   */
  let { src, size = 300, shape, alive = false, seconds = 40 }: { src: string; size?: number; shape: ShapeName; alive?: boolean; /** One full turn. */ seconds?: number } = $props();

  const name = $derived(alive ? shape : 'square');
  const calm = new MediaQuery('prefers-reduced-motion: reduce');
  const turning = $derived(alive && settings.motion && !calm.current && settings.theme !== 'terminal');

  let edge = $state<HTMLElement>();
  let face = $state<HTMLElement>();
  let angle = 0;

  // Both layers run the same turn in opposite directions. On pause they carry on to the
  // next quarter, where the square sits straight.
  $effect(() => {
    if (!edge || !face) return;
    const pair: [HTMLElement, number][] = [[edge, 1], [face, -1]];
    if (turning) {
      const from = angle;
      const spins = pair.map(([el, dir]) => el.animate([{ transform: `rotate(${from * dir}deg)` }, { transform: `rotate(${(from + 360) * dir}deg)` }], { duration: seconds * 1000, iterations: Infinity }));
      return () => {
        angle = (from + (Number(spins[0].currentTime ?? 0) / (seconds * 1000)) * 360) % 360;
        for (const s of spins) s.cancel();
      };
    }
    const from = angle;
    const to = Math.round(from / 90) * 90;
    angle = 0;
    const rest = pair.map(([el, dir]) => el.animate([{ transform: `rotate(${from * dir}deg)` }, { transform: `rotate(${to * dir}deg)` }], { duration: settings.motion ? 600 : 1, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }));
    return () => rest.forEach((r) => r.cancel());
  });
</script>

<div class="edge" bind:this={edge} style:clip-path="var(--shape-{name})">
  <div class="face" bind:this={face}><Artwork {src} {size} radius="0" /></div>
</div>

<style>
  .edge { width: 100%; aspect-ratio: 1; transition: clip-path 0.7s var(--ease); }
</style>
