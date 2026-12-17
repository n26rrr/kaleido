<script lang="ts">
  import { Aperture, ChevronDown, Clapperboard, Heart, ListMusic, LoaderCircle, Maximize, Minimize, Music, PictureInPicture2 } from '@lucide/svelte';
  import { fly } from 'svelte/transition';
  import { currentMenu, openMenu } from '../lib/menu.svelte';
  import { openMini } from '../lib/mini.svelte';
  import { nav, openArtist } from '../lib/nav.svelte';
  import { isLiked, toggleLike } from '../lib/likes.svelte';
  import { player } from '../lib/player/player.svelte';
  import { look } from '../lib/theme/look.svelte';
  import { applyAccent } from '../lib/theme/palette';
  import { setFullscreen, ui } from '../lib/ui.svelte';
  import AdCard from './AdCard.svelte';
  import Artwork from './Artwork.svelte';
  import { cast } from '../lib/cast/cast.svelte';
  import Kaleidoscope from './Kaleidoscope.svelte';
    import SungLine from './SungLine.svelte';
  import CastButton from './CastButton.svelte';
  import Controls from './Controls.svelte';
  import LyricsView from './LyricsView.svelte';
  import Progress from './Progress.svelte';
  import VideoStage from './VideoStage.svelte';
  import WindowControls from './WindowControls.svelte';

  // This screen always wears the album's colours, whatever the app's accent is.
  let root = $state<HTMLElement>();
  $effect(() => {
    if (root) applyAccent(look.art, root);
  });

  const t = $derived(player.current);
  const liked = $derived(isLiked(t));

  // Full-screen video: the controls slide away when the mouse rests.
  const video = $derived(player.picture);
  // Songs without a video play as a song, even when videos are wanted.
  const wantsVideo = $derived(player.video === 'on' || player.video === 'finding');
  const scope = $derived(ui.kaleido && !video);
  let line = $state(-1);
  let hint = $state(true);
  $effect(() => {
    if (!scope) return;
    hint = true;
    const t = setTimeout(() => (hint = false), 6000);
    return () => clearTimeout(t);
  });
  function show(what: 'song' | 'kaleido' | 'video') {
    ui.kaleido = what === 'kaleido';
    if (ui.fullscreen && what !== 'kaleido') setFullscreen(false);
    player.setVideoMode(what === 'video');
  }
  let deck = $state<HTMLElement>();
  let deckH = $state(0);
  let idle = $state(false);
  let idleTimer = 0;
  function activity() {
    idle = false;
    clearTimeout(idleTimer);
    if (ui.fullscreen) idleTimer = window.setTimeout(() => (idle = !deck?.matches(':hover')), 2600);
  }
  $effect(() => {
    ui.fullscreen;
    activity();
    return () => clearTimeout(idleTimer);
  });

  function goto(fn: () => void) {
    ui.nowPlaying = false;
    fn();
  }
</script>

<svelte:window onmousemove={activity} />

{#snippet title(t: NonNullable<typeof player.current>)}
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
{/snippet}

<div bind:this={root} class="np on-dark" class:video class:full={ui.fullscreen} class:scope class:asleep={scope && idle} role="presentation" oncontextmenu={(e) => openMenu(e, currentMenu(), t?.title)} transition:fly={{ y: 60, duration: 420, opacity: 0 }}>
  {#if t && scope}<Kaleidoscope src={t.thumb} kick={line + 1} />{/if}
  <header data-tauri-drag-region>
    <button class="icon-btn" aria-label="Close Now Playing" onclick={() => (ui.nowPlaying = false)}><ChevronDown size={22} /></button>
    <span class="label" data-tauri-drag-region>{cast.on ? `Playing on ${cast.on.name}` : 'Now Playing'}</span>
    <div class="spacer" data-tauri-drag-region></div>
    <div class="mode" role="group" aria-label="What to show">
      <button class:active={!wantsVideo && !ui.kaleido} aria-pressed={!wantsVideo && !ui.kaleido} onclick={() => show('song')}><Music size={14} /> Song</button>
      <button class:active={!wantsVideo && ui.kaleido} aria-pressed={!wantsVideo && ui.kaleido} title="See the cover through a kaleidoscope" onclick={() => show('kaleido')}><Aperture size={14} /> Kaleidoscope</button>
      <button class:active={wantsVideo} aria-pressed={wantsVideo} title={player.video === 'none' ? 'No music video found for this song' : undefined} onclick={() => show('video')}>
        {#if player.video === 'finding'}<LoaderCircle size={14} class="spin" />{:else}<Clapperboard size={14} />{/if} Video
      </button>
    </div>
    <div class="spacer" data-tauri-drag-region></div>
    <CastButton />
    <button class="icon-btn" aria-label="Mini player" title="Mini player (Ctrl+M)" onclick={() => openMini()}><PictureInPicture2 size={18} /></button>
    <WindowControls />
  </header>

  {#if t && (video || scope)}
    <div class="theatre" class:queue={ui.queue && !ui.fullscreen}>
      {#if scope}
        <div class="stage sing">
          {#if hint}<div class="hint" transition:fly={{ y: 10, duration: 300 }}>Move the mouse to look around, click for another pattern</div>{/if}
          <SungLine bind:active={line} />
        </div>
      {:else}
      <div class="stage"><!-- During ads the controls make room for YouTube's own Skip button. -->
        <VideoStage bar={idle || player.ad ? 0 : deckH} onactivity={activity} /></div>
      {/if}
      <section class="deck" bind:this={deck} bind:offsetHeight={deckH}>
        <div class="who">{@render title(t)}</div>
        <div class="mid"><Controls />{#if player.ad}<AdCard />{:else}<Progress />{/if}</div>
        <div class="side">
          <button class="icon-btn" class:on={liked} aria-label="Like" onclick={() => toggleLike(t)}><Heart size={20} fill={liked ? 'currentColor' : 'none'} /></button>
          {#if !ui.fullscreen}
            <button class="icon-btn" class:on={ui.queue} aria-label="Up next" title="Up next" onclick={() => (ui.queue = !ui.queue)}><ListMusic size={20} /></button>
          {/if}
          <button class="icon-btn" aria-label={ui.fullscreen ? 'Exit full screen' : 'Full screen'} title="Full screen (F)" onclick={() => setFullscreen(!ui.fullscreen)}>
            {#if ui.fullscreen}<Minimize size={20} />{:else}<Maximize size={20} />{/if}
          </button>
        </div>
      </section>
    </div>
  {:else if t}
    <div class="content">
      <section class="left">
        <div class="artwrap">
          {#key t.videoId}
            <div class="art" in:fly={{ y: 20, duration: 500 }}>
              <Artwork src={t.thumb} size={900} radius="min(36px, var(--r-xl))" />
            </div>
          {/key}
        </div>
        <div class="text">{@render title(t)}</div>
        {#if player.ad}<AdCard />{:else}<Progress under />{/if}
        <div class="ctl">
          <Controls big>
            {#snippet extra()}
              <button class="icon-btn" class:on={liked} aria-label="Like" aria-pressed={liked} title="Like" onclick={() => toggleLike(t)}>
                <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
              </button>
              <button class="icon-btn" class:on={ui.queue} aria-label="Up next" title="Up next" onclick={() => (ui.queue = !ui.queue)}><ListMusic size={19} /></button>
            {/snippet}
          </Controls>
        </div>
      </section>
      <section class="right" class:wait={player.ad}>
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
    /* One flat colour from the cover. Everything is the same hue at another lightness
       (Material's tones), so it's as readable on a yellow cover as on a blue one. */
    --tone: min(c * 0.6, 0.1);
    background: oklch(from var(--accent) 0.31 var(--tone) h);
    --tonal: oklch(from var(--accent) 0.41 var(--tone) h);
    --tonal-hover: oklch(from var(--accent) 0.48 var(--tone) h);
    --on-tonal: #fff;
    --text-2: rgba(255, 255, 255, 0.82);
    --text-3: rgba(255, 255, 255, 0.68);
    --play: oklch(from var(--accent) 0.9 min(c * 0.4, 0.07) h);
    --play-ink: oklch(from var(--accent) 0.25 min(c * 0.5, 0.07) h);
    display: flex;
    flex-direction: column;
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
  header > :global(.icon-btn) { width: 44px; height: 40px; color: #fff; background: var(--tonal); border-radius: min(var(--r-item), 15px); }
  header > :global(.icon-btn:hover) { background: var(--tonal-hover); }
  .label { font-size: 15px; font-weight: 600; color: #fff; }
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
    border-radius: min(36px, var(--r-xl));
    box-shadow: 0 40px 80px -34px rgba(0, 0, 0, 0.7);
  }
  .text { min-width: 0; text-align: center; flex: none; }
  .left > :global(.progress), .ctl { flex: none; }
  h1 {
    font-size: clamp(26px, 2.6vw, 40px);
    font-weight: 750;
    line-height: 1.12;
    letter-spacing: -0.004em;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .artists { margin-top: 8px; font-size: 17px; color: rgba(255, 255, 255, 0.8); }
  .dot { margin: 0 6px; opacity: 0.6; }
  .right { min-height: 0; transition: opacity 0.4s; }
  .right.wait { opacity: 0.3; } /* the words start with the song */

  /* Kaleidoscope: it fills the window, and everything on it sits in solid containers. */
  .np { --np-solid: oklch(from var(--accent) 0.25 var(--tone) h); }
  .scope .theatre { pointer-events: none; }
  .scope .deck { pointer-events: auto; padding: 14px 22px; border-radius: var(--r-panel); background: var(--np-solid); transition: transform 0.5s var(--ease), opacity 0.3s; }
  .scope .label { padding: 9px 15px; border-radius: min(var(--r-item), 15px); background: var(--tonal); }
  .stage.sing { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 12px; }
  .hint { padding: 9px 18px; border-radius: min(var(--r-pill), 20px); background: var(--np-solid); color: #fff; font-size: 14px; font-weight: 600; }
  .full.scope .stage.sing { position: static; }
  .full.scope .theatre { padding: 0 28px 24px; }
  .full.scope .deck { position: static; padding: 14px 22px; background: var(--np-solid); }
  .asleep .deck { transform: translateY(140%); opacity: 0; }
  .full.asleep { cursor: none; }

  /* Song / Video switch */
  .mode { display: flex; gap: 3px; padding: 4px; border-radius: min(var(--r-pill), 20px); background: var(--tonal); flex: none; }
  .mode button {
    display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 15px; border-radius: min(var(--r-item), 10px);
    font-size: 13px; font-weight: 650; color: rgba(255, 255, 255, 0.85); transition: background 0.2s, color 0.2s, border-radius 0.3s var(--spring);
  }
  .mode button:hover { color: #fff; }
  .mode .active, .mode .active:hover { background: var(--play); color: var(--play-ink); border-radius: min(var(--r-pill), 16px); }

  /* Music video: as big as it fits, with the controls in a row underneath. */
  .theatre {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 4px 28px 18px;
    transition: padding 0.3s var(--ease);
  }
  .theatre.queue { padding-right: min(414px, 56vw); }
  .stage { flex: 1; min-height: 0; container-type: size; display: grid; place-items: center; }
  .stage > :global(.slot) { width: min(100cqw, 100cqh * 16 / 9); height: min(100cqh, 100cqw * 9 / 16); }
  .deck { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 1.3fr) minmax(0, 1fr); align-items: center; gap: 20px; }
  .deck h1 { font-size: 20px; -webkit-line-clamp: 1; line-clamp: 1; line-height: 1.2; }
  .deck .artists { margin-top: 2px; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mid { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .deck :global(.icon-btn) { color: rgba(255, 255, 255, 0.85); }
  .side { display: flex; justify-content: flex-end; gap: 4px; }

  /* Full screen: the video covers the window; its bottom edge is cut away for the deck. */
  .np.full { background: #000; }
  .full header { display: none; }
  .full .theatre { padding: 0; }
  .full .stage { position: absolute; inset: 0; }
  .full .stage > :global(.slot) { width: 100%; height: 100%; border-radius: 0; }
  .full .deck { position: absolute; inset: auto 0 0; padding: 14px 28px 18px; background: #0b0b12; }
  @media (max-width: 800px) {
    .theatre { padding: 0 16px 12px; }
    .deck { grid-template-columns: minmax(0, 1fr) auto; row-gap: 8px; }
    .mid { grid-column: 1 / -1; grid-row: 2; width: 100%; }
    .label { display: none; }
  }

  @media (max-width: 1000px) {
    .content { grid-template-columns: minmax(280px, 1fr) minmax(0, 1.1fr); gap: 28px; padding: 4px 28px 24px; }
    .artists { font-size: 15px; }
  }
  @media (max-width: 800px) {
    .content { grid-template-columns: minmax(250px, 1fr) minmax(0, 1fr); gap: 20px; padding: 0 20px 18px; }
    .right :global(.line) { font-size: calc(22px * var(--scale)); }
  }
  @media (max-height: 760px) {
    .left { gap: 12px; }
    h1 { font-size: clamp(22px, 2.4vw, 32px); }
    .artists { margin-top: 4px; font-size: 15px; }
  }
  @media (max-height: 600px) {
    .left { gap: 8px; }
    h1 { -webkit-line-clamp: 1; line-clamp: 1; }
    .artists { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  }
</style>
