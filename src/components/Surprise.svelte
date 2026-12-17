<script lang="ts">
  import { Dices } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import { LIKED_SONGS } from '../lib/innertube/api';
  import type { Card, Shelf } from '../lib/innertube/models';
  import { openCard, quickPlay } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';
  import { settings } from '../lib/settings.svelte';
  import type { ShapeName } from '../lib/shapes';
  import { toast } from '../lib/toast.svelte';
  import ShapedArt from './ShapedArt.svelte';

  /** Covers from your Home page in turning shapes, and a button that picks one of them for you. */
  let { shelves }: { shelves: Shelf[] } = $props();

  const pool = $derived.by(() => {
    const seen = new Set<string>();
    const all: Card[] = shelves.flatMap((s) => [
      ...s.cards.filter((c) => ['album', 'single', 'playlist', 'song'].includes(c.kind) && c.browseId !== LIKED_SONGS),
      ...s.tracks.map((t): Card => ({ kind: 'song', title: t.title, subtitle: t.artists.map((a) => a.name).join(', '), thumb: t.thumb, track: t })),
    ]);
    return all.filter((c) => c.thumb && !seen.has(c.thumb) && seen.add(c.thumb));
  });

  const SPOTS: { shape: ShapeName; seconds: number }[] = [
    { shape: 'flower', seconds: 46 },
    { shape: 'cookie', seconds: 34 },
    { shape: 'sun', seconds: 58 },
  ];
  let shown = $state<number[]>([0, 1, 2]);
  let rolling = $state(false);
  let timer = 0;
  onDestroy(() => clearTimeout(timer));

  // Start somewhere different every time.
  let dealt = false;
  $effect(() => {
    if (dealt || pool.length < 4) return;
    dealt = true;
    shown = draw();
  });

  function draw(): number[] {
    const out: number[] = [];
    while (out.length < 3) {
      const n = Math.floor(Math.random() * pool.length);
      const playing = pool[n].track && pool[n].track.videoId === player.current?.videoId;
      if (!out.includes(n) && !playing) out.push(n);
    }
    return out;
  }

  /** Flick through covers, slower and slower, and play the one in the middle. */
  function roll() {
    if (rolling || pool.length < 4) return;
    rolling = true;
    const steps = settings.motion ? 13 : 1;
    const step = (i: number) => {
      shown = draw();
      if (i < steps) timer = window.setTimeout(() => step(i + 1), 60 + i * i * 2.2);
      else timer = window.setTimeout(land, settings.motion ? 650 : 0);
    };
    step(1);
  }
  function land() {
    rolling = false;
    const pick = pool[shown[1]];
    if (!pick) return;
    toast(`How about ${pick.title}?`);
    void quickPlay(pick).catch(() => toast("That one wouldn't play. Roll again"));
    if (pick.kind !== 'song') openCard(pick);
  }
</script>

{#if pool.length >= 4}
  <div class="surprise">
    <div class="covers" class:rolling>
      {#each SPOTS as s, i}
        {@const card = pool[shown[i]]}
        <button class="c{i}" disabled={rolling} title={card?.title} aria-label={card ? `Open ${card.title}` : ''} onclick={() => card && openCard(card)}>
          <ShapedArt src={card?.thumb ?? ''} size={400} shape={s.shape} seconds={rolling ? 3 : s.seconds} alive />
        </button>
      {/each}
    </div>
    <button class="btn btn-accent roll" disabled={rolling} onclick={roll}><span class="die" class:rolling><Dices size={19} /></span> Surprise me</button>
  </div>
{/if}

<style>
  .surprise { flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; animation: rise 0.6s var(--ease) both; }
  .covers { position: relative; width: 340px; height: 178px; }
  .covers button { position: absolute; display: block; transition: transform 0.5s var(--spring); }
  .covers button:hover { transform: scale(1.08) rotate(-3deg); z-index: 3; }
  .c0 { width: 116px; left: 0; top: 44px; }
  .c1 { width: 172px; left: 84px; top: 0; z-index: 2; }
  .c2 { width: 124px; right: 0; top: 30px; }
  .covers.rolling .c0 { transform: translateX(26px) scale(0.86); }
  .covers.rolling .c2 { transform: translateX(-26px) scale(0.86); }
  .covers.rolling .c1 { transform: scale(1.08); }
  .roll { margin-top: -8px; z-index: 4; }
  .roll:disabled { opacity: 1; }
  .die { display: grid; transition: transform 0.5s var(--spring); }
  .roll:hover .die { transform: rotate(-24deg) scale(1.15); }
  .die.rolling { animation: tumble 0.5s linear infinite; }
  @keyframes tumble { to { transform: rotate(360deg); } }
  @container page (max-width: 760px) { .covers { width: 250px; height: 130px; } .c0 { width: 84px; top: 34px; } .c1 { width: 126px; left: 62px; } .c2 { width: 90px; top: 24px; } }
  @container page (max-width: 600px) { .covers { display: none; } .roll { margin: 0; } .surprise { align-items: flex-start; } }
</style>
