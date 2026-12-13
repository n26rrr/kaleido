<script lang="ts">
  import { X } from '@lucide/svelte';
  import { onDestroy, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { player } from '../lib/player/player.svelte';
  import { look } from '../lib/theme/look.svelte';
  import { applyAccent } from '../lib/theme/palette';
  import { ui } from '../lib/ui.svelte';
  import TrackRow from './TrackRow.svelte';

  // Over Now Playing it wears the album's colours too.
  let drawer = $state<HTMLElement>();
  $effect(() => {
    if (!drawer) return;
    if (ui.nowPlaying) applyAccent(look.art, drawer);
    else drawer.removeAttribute('style');
  });

  const upcoming = $derived(player.order.slice(player.pos + 1));

  // ---------------------------------------------------------- drag to reorder

  const EDGE = 60; // scrolls while held this close to the top or bottom
  let body = $state<HTMLDivElement>();
  /** The song being dragged (`qi`), from one place among the upcoming ones to another. */
  let drag = $state<{ qi: number; from: number; to: number; dy: number; h: number } | null>(null);
  let press: { qi: number; from: number; y: number; scroll: number; el: HTMLElement; id: number } | null = null;
  let pointerY = 0;
  let raf = 0;

  function down(e: PointerEvent, qi: number, from: number) {
    if (e.button !== 0 || e.pointerType === 'touch' || (e.target as HTMLElement).closest('button')) return;
    press = { qi, from, y: e.clientY, scroll: body?.scrollTop ?? 0, el: e.currentTarget as HTMLElement, id: e.pointerId };
  }
  function move(e: PointerEvent) {
    if (!press) return;
    pointerY = e.clientY;
    if (!drag) {
      if (Math.abs(e.clientY - press.y) < 5) return;
      press.el.setPointerCapture(press.id);
      drag = { qi: press.qi, from: press.from, to: press.from, dy: 0, h: press.el.offsetHeight };
      raf = requestAnimationFrame(autoscroll);
    }
    place();
  }
  function place() {
    if (!press || !drag || !body) return;
    const dy = pointerY - press.y + body.scrollTop - press.scroll;
    const to = Math.max(0, Math.min(upcoming.length - 1, drag.from + Math.round(dy / drag.h)));
    drag = { ...drag, dy, to };
  }
  function autoscroll() {
    if (!drag || !body) return;
    raf = requestAnimationFrame(autoscroll);
    const r = body.getBoundingClientRect();
    const by = pointerY < r.top + EDGE ? pointerY - r.top - EDGE : pointerY > r.bottom - EDGE ? pointerY - r.bottom + EDGE : 0;
    if (!by) return;
    const was = body.scrollTop;
    body.scrollTop += Math.max(-14, Math.min(14, by / 4));
    if (body.scrollTop !== was) place();
  }
  function stop(drop: boolean) {
    const d = drag;
    press = drag = null;
    cancelAnimationFrame(raf);
    if (drop && d && d.to !== d.from) player.moveQueued(player.order.indexOf(d.qi), player.pos + 1 + d.to);
  }
  // The next song started meanwhile, so the places have shifted.
  $effect(() => {
    player.pos;
    player.listId;
    untrack(() => stop(false));
  });
  onDestroy(() => cancelAnimationFrame(raf));

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !drag) return;
    e.stopPropagation();
    stop(false);
  }

  /** Where a row is drawn during a drag: the dragged one follows the pointer, the others make room. */
  function shift(i: number): string | undefined {
    if (!drag) return undefined;
    const { from, to, dy, h } = drag;
    if (i === from) return `translateY(${dy}px)`;
    if (i > from && i <= to) return `translateY(${-h}px)`;
    if (i < from && i >= to) return `translateY(${h}px)`;
    return undefined;
  }
</script>

<svelte:window onkeydowncapture={onKey} />

<aside bind:this={drawer} class="drawer" class:on-dark={ui.nowPlaying} transition:fly={{ x: 380, duration: 380, opacity: 1 }}>
  <header>
    <h2>Queue</h2>
    <button class="icon-btn" aria-label="Close queue" onclick={() => (ui.queue = false)}><X size={18} /></button>
  </header>
  <div class="body" class:dragging={drag} bind:this={body}>
    {#if player.current}
      <div class="label">Now playing</div>
      <TrackRow track={player.current} compact onplay={() => player.toggle()} />
      <div class="label">Up next · {upcoming.length}</div>
      {#each upcoming as qi, i (qi)}
        <div
          class="slot"
          class:held={drag?.from === i}
          role="presentation"
          style:transform={shift(i)}
          onpointerdown={(e) => down(e, qi, i)}
          onpointermove={move}
          onpointerup={() => stop(true)}
          onpointercancel={() => stop(false)}
          onlostpointercapture={() => stop(false)}
        >
          <TrackRow track={player.queue[qi]} compact queued={qi} onplay={() => player.jumpTo(qi)} />
        </div>
      {:else}
        <p class="empty">Nothing queued. Add songs with the ⊕ buttons.</p>
      {/each}
    {:else}
      <p class="empty">Your queue is empty. Play anything to get started.</p>
    {/if}
  </div>
</aside>

<style>
  .drawer {
    position: absolute;
    top: 44px; /* clear the window buttons */
    right: 14px;
    bottom: calc(var(--player-h) + 24px);
    width: min(380px, calc(100vw - 28px));
    z-index: 25;
    display: flex;
    flex-direction: column;
    border-radius: var(--r-panel);
    background: var(--drawer);
    box-shadow: 0 20px 60px -10px rgba(0, 0, 0, 0.6);
  }
  /* Above Now Playing, in the album's colours: some are too dark for text. */
  .drawer.on-dark { z-index: 45; --accent-text: color-mix(in srgb, var(--accent) 50%, #fff); }
  header { display: flex; align-items: center; justify-content: space-between; padding: 20px 18px 8px 24px; }
  h2 { font-size: 26px; font-weight: 750; }
  .body { overflow-y: auto; padding: 0 10px 16px; }
  .slot { position: relative; display: flow-root; cursor: grab; }
  .dragging, .dragging .slot { cursor: grabbing; user-select: none; }
  .dragging .slot { transition: transform 0.16s var(--ease); }
  .dragging .slot.held { z-index: 2; transition: none; }
  .dragging .held :global(.row) { background: var(--popover); box-shadow: inset 0 0 0 1px var(--line), 0 14px 34px -10px rgba(0, 0, 0, 0.6); }
  .label { font-size: 15px; font-weight: 700; padding: 16px 10px 8px; }
  .empty { color: var(--text-3); padding: 8px 12px; }
</style>
