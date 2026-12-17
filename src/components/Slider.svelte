<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { settings } from '../lib/settings.svelte';

  /**
   * Material 3 Expressive slider: the part behind the handle is thick (or a wave that
   * rolls while music plays), the part ahead is a plain track. A real range input sits
   * on top, so mouse, keyboard and screen readers all work as usual.
   * `onchange` fires on release, `oninput` while dragging.
   */
  let {
    value,
    max = 100,
    step = 0.1,
    label,
    wave = false,
    moving = false,
    oninput,
    onchange,
  }: {
    value: number; max?: number; step?: number; label: string;
    wave?: boolean; /** The wave rolls while this is true and settles flat when it isn't. */ moving?: boolean;
    oninput?: (v: number) => void; onchange?: (v: number) => void;
  } = $props();

  const HANDLE = 4;
  const GAP = 6;
  const LENGTH = 34; // one wave
  const HEIGHT = 3.2; // and how far it swings either way
  const MID = 12;

  let width = $state(0);
  const at = $derived(HANDLE / 2 + (max > 0 ? Math.min(1, Math.max(0, value / max)) : 0) * Math.max(0, width - HANDLE));

  let swing = $state(0);
  let shift = $state(0);
  const calm = new MediaQuery('prefers-reduced-motion: reduce');
  const still = $derived(!settings.motion || calm.current);
  $effect(() => {
    if (!wave) return;
    const target = moving ? 1 : 0;
    if (still) { swing = target; return; }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = swing + (target - swing) * Math.min(1, dt * 7);
      swing = Math.abs(target - next) < 0.01 ? target : next;
      if (swing) shift = (shift + dt * 26) % LENGTH;
      if (target || swing) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const played = $derived.by(() => {
    const end = at - HANDLE / 2 - GAP;
    if (!wave || end < 2) return '';
    const y = (x: number) => (MID - Math.sin(((x - shift) / LENGTH) * Math.PI * 2) * HEIGHT * swing).toFixed(2);
    let d = `M2 ${y(2)}`;
    if (swing) for (let x = 5; x < end; x += 3) d += `L${x} ${y(x)}`;
    return `${d}L${end.toFixed(1)} ${y(end)}`;
  });
</script>

<div class="slider" class:wave bind:clientWidth={width} style:--at="{at}px">
  <div class="rest"></div>
  {#if wave}
    <svg width="100%" height="24" aria-hidden="true"><path d={played} /></svg>
  {:else}
    <div class="fill"></div>
  {/if}
  <div class="handle"></div>
  <input
    type="range"
    min="0"
    {max}
    {step}
    {value}
    aria-label={label}
    oninput={(e) => oninput?.(Number(e.currentTarget.value))}
    onchange={(e) => onchange?.(Number(e.currentTarget.value))}
  />
</div>

<style>
  .slider { --thick: 12px; position: relative; flex: 1; width: 100%; min-width: 0; height: 24px; border-radius: 8px; }
  .wave { --thick: 4px; }
  .slider > :not(input) { position: absolute; pointer-events: none; }
  .fill, .rest { top: 50%; height: var(--thick); margin-top: calc(var(--thick) / -2); }
  .fill { left: 0; width: max(0px, var(--at) - 6px); background: var(--play); border-radius: min(6px, var(--r-pill)) 2px 2px min(6px, var(--r-pill)); }
  .rest { left: calc(var(--at) + 6px); right: 0; background: var(--tonal-hover); border-radius: 2px min(6px, var(--r-pill)) min(6px, var(--r-pill)) 2px; }
  .wave .rest { left: calc(var(--at) + 8px); border-radius: 4px; }
  svg { inset: 0; overflow: visible; }
  path { fill: none; stroke: var(--play); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
  .handle {
    left: 0; top: 50%; width: 4px; height: 22px; margin: -11px 0 0 -2px; border-radius: 4px; background: var(--play);
    /* `translate`, not a transform: `scale` would shrink that along with the handle and pull it off the mouse. */
    translate: var(--at);
    transform: scaleY(0.82);
    transition: scale 0.25s var(--spring);
  }
  .wave .handle { height: 18px; margin-top: -9px; }
  .slider:hover .handle { scale: 1 1.2; }
  .slider:active .handle { scale: 0.6 1.3; }
  .slider:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }

  input { -webkit-appearance: none; appearance: none; position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  input::-webkit-slider-runnable-track { height: 100%; }
  input::-webkit-slider-thumb { -webkit-appearance: none; width: 4px; height: 24px; }
</style>
