<script lang="ts">
  import { LoaderCircle, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import { player } from '../lib/player/player.svelte';

  /**
   * Previous, play and next. Big: they fill the width, with shuffle, repeat and `extra` in a pill below.
   * Mini: just the three, filling the width.
   */
  let { big = false, mini = false, extra }: { big?: boolean; mini?: boolean; extra?: Snippet } = $props();
  const s = $derived(big ? 1.3 : 1);
  const waiting = $derived(player.buffering && player.playing);
</script>

{#snippet shuffle()}
  <button class="toggle-btn" class:on={player.shuffle} aria-label="Shuffle" aria-pressed={player.shuffle} title="Shuffle" onclick={() => player.toggleShuffle()}>
    <Shuffle size={18} />
  </button>
{/snippet}
{#snippet repeat()}
  <button class="toggle-btn" class:on={player.repeat !== 'off'} aria-label="Repeat: {player.repeat}" title="Repeat: {player.repeat}" onclick={() => player.cycleRepeat()}>
    {#if player.repeat === 'one'}<Repeat1 size={18} />{:else}<Repeat size={18} />{/if}
  </button>
{/snippet}

<div class="controls" class:big class:mini>
  {#if !big && !mini}{@render shuffle()}{/if}
  <div class="group">
    <button class="side" aria-label="Previous" title="Previous" disabled={!player.current} onclick={() => player.prev()}>
      <SkipBack size={19 * s} fill="currentColor" />
    </button>
    <button class="pp" class:playing={player.playing} aria-label={player.playing ? 'Pause' : 'Play'} disabled={!player.current} onclick={() => player.toggle()}>
      {#if waiting}
        <LoaderCircle size={22 * s} class="spin" />
      {:else if player.playing}
        <Pause size={22 * s} fill="currentColor" strokeWidth={0} />
      {:else}
        <Play size={22 * s} fill="currentColor" strokeWidth={0} />
      {/if}
    </button>
    <button class="side" aria-label="Next" title="Next" disabled={!player.current} onclick={() => player.next()}>
      <SkipForward size={19 * s} fill="currentColor" />
    </button>
  </div>
  {#if !big && !mini}{@render repeat()}{/if}
</div>
{#if big}
  <div class="pill">{@render shuffle()}{@render repeat()}{@render extra?.()}</div>
{/if}

<style>
  .controls { display: flex; align-items: center; justify-content: center; gap: 10px; }
  .group { --h: 44px; display: flex; gap: 6px; height: var(--h); }
  .group button {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    height: 100%;
    border-radius: min(var(--r-pill), calc(var(--h) / 2));
    transition: width 0.35s var(--spring), flex-grow 0.35s var(--spring), border-radius 0.35s var(--spring), background 0.2s;
  }
  .group button:disabled { opacity: 0.45; pointer-events: none; }
  .side { width: 52px; background: var(--tonal); color: var(--on-tonal); }
  .side:hover { background: var(--tonal-hover); }
  .pp { width: 72px; background: var(--play); color: var(--play-ink); }
  .pp:hover { background: color-mix(in srgb, var(--play) 88%, var(--text)); }
  /* Round while paused, squarer while playing; whatever is pressed squeezes its neighbours. */
  .group .pp.playing { border-radius: min(var(--r-item), calc(var(--h) / 3)); }
  .group button:active { border-radius: min(var(--r-item), calc(var(--h) / 4)); }
  .side:active { width: 60px; }
  .pp:active { width: 80px; }
  .group:has(.side:active) .pp { width: 64px; }
  .group:has(.pp:active) .side { width: 48px; }

  .big { width: 100%; }
  .big .group { --h: 84px; flex: 1; gap: 10px; }
  .big .group button { width: auto; min-width: 0; }
  .big .side { flex: 1 1 0; }
  .big .pp { flex: 1.25 1 0; }
  .big .group .side { border-radius: min(var(--r-xl), calc(var(--h) / 2.6)); }
  .big .side:active, .big .pp:active { flex-grow: 1.45; }
  .big .group button:active { border-radius: min(var(--r-item), calc(var(--h) / 4)); }

  .toggle-btn {
    display: grid; place-items: center; width: 40px; height: 40px; flex: none;
    border-radius: min(var(--r-pill), 20px); color: var(--text-2);
    transition: background 0.2s, color 0.2s, border-radius 0.3s var(--spring), transform 0.3s var(--spring);
  }
  .toggle-btn:hover { color: var(--text); background: var(--surface-hover); }
  .toggle-btn:active { transform: scale(0.92); }
  .toggle-btn.on { border-radius: min(var(--r-item), 13px); background: var(--tonal); color: var(--on-tonal); }

  .pill { display: flex; justify-content: center; gap: 6px; width: fit-content; margin: 12px auto 0; padding: 6px; border-radius: min(var(--r-pill), 28px); background: var(--tonal); }
  .pill > :global(button) { width: 58px; height: 44px; color: var(--on-tonal); }
  .pill > :global(button:hover) { background: var(--surface-hover); }
  .pill .toggle-btn.on, .pill :global(.icon-btn.on) { background: var(--play); color: var(--play-ink); border-radius: min(var(--r-item), 15px); }

  @media (max-width: 1000px) { .controls:not(.big) { gap: 4px; } }
  @media (max-width: 760px) {
    .side { width: 42px; }
    .pp { width: 56px; }
    .side:active { width: 48px; }
    .pp:active { width: 62px; }
    .group:has(.side:active) .pp { width: 50px; }
    .group:has(.pp:active) .side { width: 39px; }
  }
  @media (max-height: 680px), (max-width: 820px) {
    .controls:not(.big) .group { --h: 38px; }
    .controls:not(.big) .toggle-btn { width: 36px; height: 36px; }
  }
  @media (max-height: 760px) {
    .big .group { --h: 66px; }
    .pill { margin-top: 9px; padding: 4px; }
    .pill > :global(button) { height: 38px; width: 52px; }
  }
  @media (max-height: 600px) { .big .group { --h: 54px; } .pill > :global(button) { height: 34px; } }
  .mini { flex: 1; min-width: 0; }
  .controls.mini .group { --h: 48px; flex: 1; }
  .controls.mini .group button { flex: 1 1 0; min-width: 0; }
  .controls.mini .group .pp { flex-grow: 1.5; }
  .controls.mini .group .side:active { flex-grow: 1.25; }
  .controls.mini .group .pp:active { flex-grow: 1.9; }
  :global(.spin) { animation: spin 0.9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
