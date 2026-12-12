<script lang="ts">
  import { ChevronDown, Heart, ListMusic } from '@lucide/svelte';
  import { onDestroy, onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { sized } from '../lib/innertube/parse';
  import { nav, openArtist } from '../lib/nav.svelte';
  import { player } from '../lib/player/player.svelte';
  import { Fluid } from '../lib/theme/fluid';
  import { DEFAULT_PALETTE, extractPalette } from '../lib/theme/palette';
  import { ui } from '../lib/ui.svelte';
  import Artwork from './Artwork.svelte';
  import Controls from './Controls.svelte';
  import LyricsView from './LyricsView.svelte';
  import Progress from './Progress.svelte';
  import WindowControls from './WindowControls.svelte';

  let canvas = $state<HTMLCanvasElement>();
  let fluid: Fluid | null = null;

  onMount(() => {
    try {
      fluid = new Fluid(canvas!, DEFAULT_PALETTE.fluid, 0.4);
      fluid.start();
    } catch (e) {
      console.warn('fluid background unavailable', e);
    }
  });
  onDestroy(() => fluid?.destroy());

  $effect(() => {
    const thumb = player.current?.thumb;
    if (thumb) extractPalette(sized(thumb, 200)).then((p) => fluid?.setColors(p.fluid));
  });

  const t = $derived(player.current);
  const liked = $derived(t ? !!player.liked[t.videoId] : false);

  function goto(fn: () => void) {
    ui.nowPlaying = false;
    fn();
  }
</script>

<div class="np" transition:fly={{ y: 60, duration: 420, opacity: 0 }}>
  <canvas bind:this={canvas} class="fluid"></canvas>
  <div class="shade"></div>

  <header data-tauri-drag-region>
    <button class="icon-btn" aria-label="Close Now Playing" onclick={() => (ui.nowPlaying = false)}><ChevronDown size={22} /></button>
    <span class="label" data-tauri-drag-region>Now Playing</span>
    <div class="spacer" data-tauri-drag-region></div>
    <button class="icon-btn hq" aria-label="Up next" title="Up next" onclick={() => (ui.queue = !ui.queue)}><ListMusic size={19} /></button>
    <WindowControls />
  </header>

  {#if t}
    <div class="content">
      <section class="left">
        <div class="artwrap">
          {#key t.videoId}
            <div class="art" in:fly={{ y: 20, duration: 500 }}>
              <Artwork src={t.thumb} size={900} radius="28px" />
            </div>
          {/key}
        </div>
        <div class="info">
          <span class="balance" aria-hidden="true"></span>
          <div class="text">
            <h1>{t.title}</h1>
            <div class="artists">
              {#each t.artists as a, i}
                <button class="link" onclick={() => goto(() => openArtist(a))}>{a.name}</button>{i < t.artists.length - 1 ? ', ' : ''}
              {/each}
              {#if t.album?.id}
                <span class="dot">·</span>
                <button class="link" onclick={() => goto(() => nav.go({ name: 'collection', id: t.album!.id! }))}>{t.album.name}</button>
              {/if}
            </div>
          </div>
          <button class="icon-btn" class:on={liked} aria-label="Like" onclick={() => player.toggleLike(t)}>
            <Heart size={22} fill={liked ? 'currentColor' : 'none'} />
          </button>
        </div>
        <Progress />
        <div class="ctl">
          <Controls big />
        </div>
        <button class="queue-btn" onclick={() => (ui.queue = !ui.queue)}><ListMusic size={16} /> Up next</button>
      </section>
      <section class="right">
        <LyricsView />
      </section>
    </div>
  {/if}
</div>

<style>
  .np {
    position: absolute;
    inset: 0;
    z-index: 40;
    overflow: hidden;
    background: var(--accent-deep);
    display: flex;
    flex-direction: column;
  }
  .fluid {
    position: absolute;
    inset: -10%;
    width: 120%;
    height: 120%;
    filter: blur(50px) saturate(150%);
  }
  .shade {
    position: absolute;
    inset: 0;
    background: radial-gradient(120% 90% at 30% 50%, transparent, rgba(0, 0, 0, 0.45));
  }
  header {
    position: relative;
    height: var(--topbar-h);
    display: flex;
    align-items: center;
    gap: 10px;
    padding-left: 22px;
    flex: none;
  }
  header .icon-btn { color: #fff; background: rgba(0, 0, 0, 0.2); }
  .label { font-size: 12px; font-weight: 750; letter-spacing: 0.16em; text-transform: uppercase; color: rgba(255, 255, 255, 0.85); }
  .spacer { flex: 1; align-self: stretch; }
  .content {
    position: relative;
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(320px, 0.9fr) minmax(0, 1.1fr);
    gap: clamp(32px, 5vw, 90px);
    padding: 8px clamp(32px, 5vw, 90px) 32px;
  }
  .left {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 16px;
    min-width: 0;
    min-height: 0;
    max-width: 520px;
    justify-self: end;
    width: 100%;
  }
  /* The artwork takes whatever height is left once the title, progress, controls
     and Up next have their space, so nothing below it is ever pushed off screen.
     It's a square: the smaller of the slot's width and height, centred. */
  .artwrap {
    flex: 1 1 0;
    min-height: 0;
    max-height: 530px;
    container-type: size;
    display: grid;
    place-items: center;
  }
  .art {
    width: min(100cqw, 100cqh, 520px);
    border-radius: 28px;
    box-shadow: 0 50px 90px -30px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.08);
  }
  /* Title centred under the artwork; the Like button sits on the right,
     balanced by an empty slot of the same width on the left. */
  .info { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: start; gap: 8px; flex: none; }
  .text { min-width: 0; text-align: center; }
  .left > :global(.progress), .ctl, .queue-btn { flex: none; }
  h1 {
    font-size: clamp(26px, 2.6vw, 40px);
    font-weight: 800;
    line-height: 1.05;
    letter-spacing: -0.03em;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .artists { margin-top: 8px; font-size: 17px; color: rgba(255, 255, 255, 0.8); }
  .dot { margin: 0 6px; opacity: 0.6; }
  .info .icon-btn { color: rgba(255, 255, 255, 0.85); flex: none; }
  .info .icon-btn.on { color: #fff; }
  .ctl { margin-top: 4px; }
  .ctl :global(.icon-btn) { color: rgba(255, 255, 255, 0.85); }
  .ctl :global(.icon-btn.on) { color: #fff; background: rgba(255, 255, 255, 0.16); }
  .left :global(.t) { color: rgba(255, 255, 255, 0.7); }
  .queue-btn {
    align-self: center;
    display: inline-flex; align-items: center; gap: 8px;
    padding: 8px 16px; border-radius: 999px; font-weight: 600; font-size: 13px;
    background: rgba(0, 0, 0, 0.22); color: rgba(255, 255, 255, 0.9);
  }
  .queue-btn:hover { background: rgba(0, 0, 0, 0.35); }
  .right { min-height: 0; }
  .hq { display: none; align-self: center; }

  @media (max-width: 1000px) {
    .content { grid-template-columns: minmax(280px, 1fr) minmax(0, 1.1fr); gap: 28px; padding: 4px 28px 24px; }
    .artists { font-size: 15px; }
    .ctl :global(.controls.big) { gap: 12px; }
  }
  @media (max-width: 800px) {
    .content { grid-template-columns: minmax(250px, 1fr) minmax(0, 1fr); gap: 20px; padding: 0 20px 18px; }
    .ctl :global(.big .icon-btn) { width: 40px; height: 40px; }
    .ctl :global(.big .pp) { width: 60px; height: 60px; }
    .right :global(.line) { font-size: 22px; }
  }
  @media (max-height: 760px) {
    .left { gap: 12px; }
    h1 { font-size: clamp(22px, 2.4vw, 32px); }
    .artists { margin-top: 4px; font-size: 15px; }
    .ctl { margin-top: 0; }
    .ctl :global(.big .pp) { width: 58px; height: 58px; }
    .ctl :global(.big .icon-btn) { width: 42px; height: 42px; }
  }
  /* Very short windows: Up next moves into the header to leave room for the art. */
  @media (max-height: 600px) {
    .queue-btn { display: none; }
    .hq { display: grid; }
    h1 { -webkit-line-clamp: 1; line-clamp: 1; }
    .artists { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  }
</style>
