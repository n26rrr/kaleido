<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { breakProgress, singingAt, singingTimes, splitLyric, wordFill, type LyricParts, type Lyrics } from '../lib/lyrics';
  import { listenFor, lyricsId, lyricsShift, lyricTime, shiftLabel, STEP } from '../lib/lyricshift.svelte';
  import BreakBar from './BreakBar.svelte';
  import { player } from '../lib/player/player.svelte';
  import { settings } from '../lib/settings.svelte';
  import { trackLyrics } from '../lib/tracklyrics';

  let lyrics = $state<Lyrics | null>(null);
  let status = $state<'loading' | 'ok' | 'none'>('loading');
  let active = $state(-1);
  let progress = $state(0);
  /** How far through an instrumental (or the intro) the song is. */
  let pause = $state(0);
  let box = $state<HTMLDivElement>();
  let userScrollAt = 0;

  // Each line split into main words + bracketed backing vocals.
  const synced = $derived<LyricParts[]>(lyrics?.synced?.map((l) => splitLyric(l.text)) ?? []);
  const times = $derived(singingTimes(lyrics?.synced ?? []));
  const plain = $derived<LyricParts[]>(lyrics?.plain && !lyrics.synced?.length ? lyrics.plain.split(/\r?\n/).map(splitLyric) : []);

  // The music video has its own lyrics: the words come at other times.
  const soundingId = $derived((player.sounding ?? player.current)?.videoId);
  const shift = $derived(lyricsShift.of(soundingId));

  $effect(() => {
    const id = soundingId;
    const song = untrack(() => player.current);
    const t = untrack(() => player.sounding ?? player.current);
    if (!id || !song || !t) return;
    status = 'loading';
    lyrics = null;
    active = -1;
    box?.scrollTo({ top: 0 });
    void trackLyrics(t, song).then((l) => {
      if (soundingId !== id) return;
      lyrics = l;
      status = l ? 'ok' : 'none';
    });
  });

  // While these lyrics are up, listen for the singing to line them up.
  $effect(() => listenFor(soundingId, lyrics?.synced ?? []));

  // Follow playback every frame: active line, karaoke fill, auto-scroll.
  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const lines = lyrics?.synced;
    if (!lines?.length) return;
    const t = lyricTime();
    const now = singingAt(lines, times, t);
    progress = now.progress;
    pause = now.active < 0 || !lines[now.active].text ? breakProgress(lines, now.active, t) : 0;
    if (now.active !== active) {
      active = now.active;
      follow(active);
    }
  };
  raf = requestAnimationFrame(tick);
  onDestroy(() => cancelAnimationFrame(raf));

  function follow(idx: number) {
    if (!box || Date.now() - userScrollAt < 3000) return;
    const el = box.querySelectorAll<HTMLElement>('.line')[Math.max(0, idx)];
    if (el) box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.36, behavior: 'smooth' });
  }

  /** Fill for one word of line i: lit, unlit, or part-way through the active line. */
  function fill(i: number, w: LyricParts['main'][number], parts: LyricParts): number {
    if (i < active) return 1;
    if (i > active) return 0;
    if (!settings.lyricsKaraoke) return 1;
    return wordFill(w, progress, parts.total);
  }
</script>

<div class="lyrics size-{settings.lyricsSize}" bind:this={box} onwheel={() => (userScrollAt = Date.now())}>
  {#if status === 'loading'}
    <div class="loading">
      {#each [70, 52, 84, 60, 44] as w}<div class="skeleton" style:width="{w}%"></div>{/each}
    </div>
  {:else if lyrics?.synced?.length}
    <div class="pad"></div>
    {#if lyrics.synced[0].t >= 3}
      <div class="intro" class:active={active < 0}><BreakBar p={active < 0 ? pause : 1} /></div>
    {/if}
    {#each lyrics.synced as line, i}
      {@const parts = synced[i]}
      <button
        class="line"
        class:active={i === active}
        class:past={i < active}
        class:gap={!parts.total}
        onclick={() => player.seek(line.t + shift)}
      >
        {#if !parts.total}
          <span class="dots"><BreakBar p={i < active ? 1 : i === active ? pause : 0} /></span>
        {:else}
          {#if parts.main.length}
            <span class="main">{#each parts.main as w}{@const p = fill(i, w, parts)}<span class="w" class:on={p > 0} style:--p={p}>{w.text}</span>{' '}{/each}</span>
          {/if}
          {#if parts.bg.length}
            <span class="bg">{#each parts.bg as w}{@const p = fill(i, w, parts)}<span class="w" class:on={p > 0} style:--p={p}>{w.text}</span>{' '}{/each}</span>
          {/if}
        {/if}
      </button>
    {/each}
    <div class="src">
      <span>Lyrics from {lyrics.source}{#if lyricsShift.heard(soundingId)} · lined up with the singing{/if}</span>
      <span class="shift" title="Lyrics ahead of the singer, or behind? Move them for this song. Keys: [ and ]">
        <button onclick={() => lyricsShift.nudge(lyricsId(), -STEP)}>Earlier</button>
        <span class="now">{shiftLabel(lyricsShift.byHand(soundingId))}</span>
        <button onclick={() => lyricsShift.nudge(lyricsId(), STEP)}>Later</button>
      </span>
    </div>
    <div class="pad"></div>
  {:else if plain.length}
    <div class="plain">
      {#each plain as parts}
        {#if !parts.total}
          <div class="pgap"></div>
        {:else}
          {#if parts.main.length}<div class="pmain">{parts.main.map((w) => w.text).join(' ')}</div>{/if}
          {#if parts.bg.length}<div class="pbg">{parts.bg.map((w) => w.text).join(' ')}</div>{/if}
        {/if}
      {/each}
    </div>
    <div class="src">Lyrics from {lyrics?.source} · not time-synced</div>
  {:else}
    <div class="none">
      <div class="big">Just vibes.</div>
      <p>No lyrics found for this one.</p>
    </div>
  {/if}
</div>

<style>
  .lyrics {
    height: 100%;
    overflow-y: auto;
    padding: 0 24px 0 8px;
    mask-image: linear-gradient(180deg, transparent, #000 14%, #000 80%, transparent);
    scrollbar-width: none;
  }
  .lyrics { --scale: 1; }
  .size-s { --scale: 0.78; }
  .size-l { --scale: 1.25; }
  .lyrics::-webkit-scrollbar { display: none; }
  .pad { height: 34vh; }
  .line {
    display: block;
    text-align: left;
    width: 100%;
    font-family: var(--font-display);
    font-size: calc(clamp(26px, 2.6vw, 42px) * var(--scale));
    font-weight: 800;
    line-height: 1.18;
    letter-spacing: -0.004em;
    padding: 10px 0;
    transform-origin: left center;
    transform: scale(0.94);
    opacity: 0.8;
    transition: transform 0.5s var(--spring), opacity 0.4s;
  }
  .line.past { opacity: 0.5; }
  .line:hover { opacity: 1; }
  .line.active { transform: scale(1); opacity: 1; }
  .main, .bg { display: block; }
  /* Backing vocals: their own, smaller line under the main one. */
  .bg {
    font-size: 0.6em;
    font-weight: 700;
    letter-spacing: 0;
    line-height: 1.25;
    margin-top: 6px;
  }
  .bg:only-child { margin-top: 0; }
  /* Each word carries its own gradient, so wrapped lines fill one after another. */
  .w {
    display: inline-block;
    padding-bottom: 0.1em;
    margin-bottom: -0.1em;
    --lit: #fff;
    --dim: rgba(255, 255, 255, 0.45);
    color: transparent;
    background: linear-gradient(
      90deg,
      var(--lit) calc(var(--p) * 115% - 15%),
      var(--dim) calc(var(--p) * 115%)
    );
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  /* A word rises gently as it is sung and stays up; the line settles once it is over. */
  .w { transition: translate 0.9s cubic-bezier(0.22, 1, 0.36, 1); }
  .active .w.on { translate: 0 -0.07em; }
  .bg .w { --dim: rgba(255, 255, 255, 0.4); --lit: rgba(255, 255, 255, 0.92); }
  .dots { display: block; padding: 0.45em 0; color: rgba(255, 255, 255, 0.4); }
  .active .dots { color: rgba(255, 255, 255, 0.85); }
  .intro { padding: 10px 0 18px; color: rgba(255, 255, 255, 0.4); transition: color 0.4s; }
  .intro.active { color: rgba(255, 255, 255, 0.85); }
  .plain {
    font-family: var(--font-display);
    font-size: calc(clamp(22px, 2vw, 30px) * var(--scale));
    font-weight: 700;
    line-height: 1.45;
    padding: 12vh 0 4vh;
    color: rgba(255, 255, 255, 0.92);
    user-select: text;
  }
  .pbg { font-size: 0.62em; color: rgba(255, 255, 255, 0.6); line-height: 1.3; margin: 2px 0 6px; }
  .pgap { height: 0.9em; }
  .src { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; color: rgba(255, 255, 255, 0.5); font-size: 13px; padding: 24px 0; }
  .shift { display: inline-flex; align-items: center; gap: 4px; padding: 3px; border-radius: 999px; background: rgba(255, 255, 255, 0.08); }
  .shift button { padding: 5px 12px; border-radius: 999px; color: rgba(255, 255, 255, 0.8); font-weight: 600; transition: background 0.15s; }
  .shift button:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }
  .shift .now { min-width: 86px; text-align: center; color: rgba(255, 255, 255, 0.9); font-weight: 600; }
  .none { height: 100%; display: flex; flex-direction: column; justify-content: center; }
  .none .big { font-family: var(--font-display); font-size: 64px; font-weight: 800; letter-spacing: -0.004em; }
  .none p { color: rgba(255, 255, 255, 0.65); font-size: 17px; }
  .loading { padding-top: 30vh; display: flex; flex-direction: column; gap: 22px; }
  .loading .skeleton { height: 34px; }
</style>
