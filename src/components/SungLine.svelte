<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { breakProgress, singingAt, singingTimes, splitLyric, wordFill, type LyricLine } from '../lib/lyrics';
  import { listenFor, lyricTime } from '../lib/lyricshift.svelte';
  import BreakBar from './BreakBar.svelte';
  import { player } from '../lib/player/player.svelte';
  import { trackLyrics } from '../lib/tracklyrics';

  /** Only the line being sung, big, on a solid container. `active` says which line it is. */
  let { active = $bindable(-1) }: { active?: number } = $props();
  let lines = $state.raw<LyricLine[]>([]);
  let progress = $state(0);
  let pause = $state(0);
  const times = $derived(singingTimes(lines));
  const id = $derived((player.sounding ?? player.current)?.videoId);

  $effect(() => {
    const want = id;
    const song = untrack(() => player.current);
    const now = untrack(() => player.sounding ?? player.current);
    lines = [];
    active = -1;
    if (!want || !song || !now) return;
    void trackLyrics(now, song).then((l) => {
      if (id === want) lines = l?.synced ?? [];
    });
  });

  // While these lyrics are up, listen for the singing to line them up.
  $effect(() => listenFor(id, lines));

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (!lines.length) return;
    const t = lyricTime();
    ({ active, progress } = singingAt(lines, times, t));
    pause = active < 0 || !lines[active].text ? breakProgress(lines, active, t) : 0;
  };
  raf = requestAnimationFrame(tick);
  onDestroy(() => cancelAnimationFrame(raf));

  const parts = $derived(splitLyric(lines[active]?.text ?? ''));
  const words = $derived(parts.main.length ? parts.main : parts.bg);
</script>

{#if words.length && !player.ad}
  {#key active}
    <div class="sung" in:fly={{ y: 26, duration: 380 }}>
      {#each words as w}{@const p = wordFill(w, progress, parts.total)}<span class="w" class:on={p > 0} style:opacity={0.45 + 0.55 * p}>{w.text}</span>{' '}{/each}
    </div>
  {/key}
{:else if lines.length && !player.ad && (active >= 0 || lines[0].t >= 3)}
  <div class="sung pause" in:fly={{ y: 26, duration: 380 }}><BreakBar p={pause} width="112px" /></div>
{/if}

<style>
  .sung {
    max-width: min(900px, 84vw); padding: 16px 30px 18px; border-radius: min(var(--r-xl), 30px);
    background: var(--np-solid); color: #fff; text-align: center; text-wrap: balance;
    font-family: var(--font-display); font-size: clamp(26px, 3.2vw, 46px); font-weight: 800; line-height: 1.12;
  }
  /* A word rises gently as it is sung and stays up. */
  .pause { padding: 20px 26px; }
  .w { display: inline-block; transition: translate 0.9s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s linear; }
  .w.on { translate: 0 -0.07em; }
</style>
