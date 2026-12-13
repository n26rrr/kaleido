<script lang="ts">
  /**
   * The guide on a first install: dims the app and lights up one part at a time.
   * Nothing behind it can be clicked, but the window's own buttons still work.
   */
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { engine } from '../lib/engine.svelte';
  import { endTour, tour } from '../lib/tour.svelte';
  import { placeCard, tourSteps, type Box } from '../lib/toursteps';
  import WindowControls from './WindowControls.svelte';

  const steps = $derived(tourSteps(engine.loggedIn));
  const step = $derived(steps[tour.step] ?? steps[0]);
  const last = $derived(tour.step === steps.length - 1);

  const PAD = 6;
  let card = $state<HTMLDivElement>();
  let win = $state({ w: innerWidth, h: innerHeight });
  let size = $state({ w: 340, h: 200 });
  let target = $state<Box | null>(null);
  const pos = $derived(placeCard(target, step.side, size, win));

  function measure() {
    if (tour.step < 0) return; // fading out
    win = { w: innerWidth, h: innerHeight };
    if (card) size = { w: card.offsetWidth, h: card.offsetHeight };
    const r = step.at.map((s) => document.querySelector(s)?.getBoundingClientRect()).find((b) => b && b.width > 0 && b.height > 0);
    if (!r) return void (target = null);
    // Kept inside the window, so the outline is never cut off.
    const x = Math.max(3, r.x - PAD);
    const y = Math.max(3, r.y - PAD);
    target = { x, y, w: Math.min(win.w - 3, r.right + PAD) - x, h: Math.min(win.h - 3, r.bottom + PAD) - y };
  }

  $effect(() => {
    step;
    void tick().then(() => {
      measure();
      card?.querySelector<HTMLElement>('[data-next]')?.focus({ preventScroll: true });
    });
    // The side menu folds and the sign-in card comes and goes on their own.
    const t = setInterval(measure, 250);
    return () => clearInterval(t);
  });

  const back = () => { if (tour.step > 0) tour.step--; };
  const next = () => { if (last) endTour(); else tour.step++; };

  // Ahead of the app's own shortcuts, so Space presses a button here and doesn't start music.
  function onKey(e: KeyboardEvent) {
    if (tour.step < 0) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') endTour();
    else if (e.key === 'ArrowRight' && !last) next();
    else if (e.key === 'ArrowLeft') back();
    if (e.key !== 'Tab' || !card) return;
    const stops = [...card.querySelectorAll<HTMLElement>('button')];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
  }
</script>

<svelte:window onkeydowncapture={onKey} onresize={measure} />

<div class="tour" id="kaleido-tour" transition:fade={{ duration: 200 }}>
  {#if target}
    <div class="light" style:left="{target.x}px" style:top="{target.y}px" style:width="{target.w}px" style:height="{target.h}px"></div>
  {:else}
    <div class="dim"></div>
  {/if}
  <div class="top on-dark" data-tauri-drag-region><WindowControls /></div>

  <div bind:this={card} class="card" role="dialog" aria-modal="true" aria-labelledby="kaleido-tour-title" aria-describedby="kaleido-tour-text" style:left="{pos.x}px" style:top="{pos.y}px">
    <h2 id="kaleido-tour-title">{step.title}</h2>
    <p id="kaleido-tour-text">{step.text}</p>
    <div class="foot">
      {#if tour.step === 0}
        <button class="btn btn-ghost" onclick={endTour}>Skip</button>
        <button class="btn btn-accent" data-next onclick={next}>Show me around</button>
      {:else}
        <span class="count" aria-label="Step {tour.step} of {steps.length - 1}">{tour.step} of {steps.length - 1}</span>
        {#if !last}<button class="skip" onclick={endTour}>Skip</button>{/if}
        <button class="btn btn-ghost" onclick={back}>Back</button>
        <button class="btn btn-accent" data-next onclick={next}>{last ? 'Start listening' : 'Next'}</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .tour { position: fixed; inset: 0; z-index: 80; overflow: hidden; }
  .dim { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.66); }
  .light {
    position: absolute;
    border-radius: min(22px, var(--r-panel));
    box-shadow: 0 0 0 2px var(--accent), 0 0 0 200vmax rgba(0, 0, 0, 0.66);
    transition: left 0.35s var(--ease), top 0.35s var(--ease), width 0.35s var(--ease), height 0.35s var(--ease);
  }
  .top { position: absolute; inset: 0 0 auto; height: 36px; display: flex; justify-content: flex-end; }
  .card {
    position: absolute;
    width: min(340px, calc(100vw - 32px));
    padding: 20px;
    border-radius: min(24px, var(--r-panel));
    background: var(--popover);
    color: var(--text);
    box-shadow: inset 0 0 0 1px var(--line), 0 30px 80px -20px rgba(0, 0, 0, 0.7);
    transition: left 0.35s var(--ease), top 0.35s var(--ease);
  }
  h2 { font-size: 22px; font-weight: 800; line-height: 1.2; }
  p { margin-top: 8px; color: var(--text-2); font-size: 14.5px; line-height: 1.5; }
  .foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 18px; }
  .foot .btn { height: 38px; padding: 0 16px; font-size: 14px; white-space: nowrap; }
  .count { margin-right: auto; color: var(--text-2); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .skip { padding: 8px; color: var(--text-2); font-size: 14px; font-weight: 600; border-radius: var(--r-item); }
  .skip:hover { color: var(--text); }
  .foot button:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
</style>
