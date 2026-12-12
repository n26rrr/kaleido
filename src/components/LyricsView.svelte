<script lang="ts">
  import { onDestroy } from 'svelte';
  import { api } from '../lib/innertube/api';
  import type { Track } from '../lib/innertube/models';
  import { activeIndex, fetchLyrics, splitLyric, wordFill, type LyricParts, type Lyrics } from '../lib/lyrics';
  import { player } from '../lib/player/player.svelte';
  import { settings } from '../lib/settings.svelte';

  let lyrics = $state<Lyrics | null>(null);
  let status = $state<'loading' | 'ok' | 'none'>('loading');
  let active = $state(-1);
  let progress = $state(0);
  let box = $state<HTMLDivElement>();
  let userScrollAt = 0;

  // Each line split into main words + bracketed backing vocals.
  const synced = $derived<LyricParts[]>(lyrics?.synced?.map((l) => splitLyric(l.text)) ?? []);
  const plain = $derived<LyricParts[]>(lyrics?.plain && !lyrics.synced?.length ? lyrics.plain.split(/\r?\n/).map(splitLyric) : []);

  async function load(t: Track): Promise<Lyrics | null> {
    const found = await fetchLyrics({
      title: t.title,
      artist: t.artists[0]?.name ?? '',
      album: t.album?.name,
      duration: t.duration || player.duration || undefined,
    });
    if (found?.synced?.length) return found;
    // Fall back to the music service's own (unsynced) lyrics.
    try {
      const q = await api.next({ videoId: t.videoId });
      if (q.lyricsId) {
        const p = await api.lyrics(q.lyricsId);
        if (p) return { plain: p.text, source: p.source.replace(/^Source:\s*/, '') };
      }
    } catch {
      /* no lyrics */
    }
    return found;
  }

  $effect(() => {
    const t = player.current;
    if (!t) return;
    const id = t.videoId;
    status = 'loading';
    lyrics = null;
    active = -1;
    box?.scrollTo({ top: 0 });
    load(t).then((l) => {
      if (player.current?.videoId !== id) return;
      lyrics = l;
      status = l ? 'ok' : 'none';
    });
  });

  // Follow playback every frame: active line, karaoke fill, auto-scroll.
  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const lines = lyrics?.synced;
    if (!lines?.length) return;
    const pos = player.position() + 0.2; // slight lead feels in sync
    const idx = activeIndex(lines, pos);
    if (idx !== active) {
      active = idx;
      follow(idx);
    }
    if (idx >= 0) {
      const end = lines[idx + 1]?.t ?? lines[idx].t + 5;
      // Lines are often followed by a pause: aim to finish the sweep a little early.
      const span = Math.min(8, Math.max(0.5, (end - lines[idx].t) * 0.92));
      progress = Math.min(1, (pos - lines[idx].t) / span);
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
    {#each lyrics.synced as line, i}
      {@const parts = synced[i]}
      <button
        class="line"
        class:active={i === active}
        class:past={i < active}
        class:gap={!parts.total}
        onclick={() => player.seek(line.t)}
      >
        {#if !parts.total}
          <span class="dots">• • •</span>
        {:else}
          {#if parts.main.length}
            <span class="main">{#each parts.main as w}<span class="w" style:--p={fill(i, w, parts)}>{w.text}</span>{' '}{/each}</span>
          {/if}
          {#if parts.bg.length}
            <span class="bg">{#each parts.bg as w}<span class="w" style:--p={fill(i, w, parts)}>{w.text}</span>{' '}{/each}</span>
          {/if}
        {/if}
      </button>
    {/each}
    <div class="src">Lyrics from {lyrics.source}</div>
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
    letter-spacing: -0.02em;
    padding: 10px 0;
    transform-origin: left center;
    transform: scale(0.94);
    opacity: 0.55;
    filter: blur(0.6px);
    transition: transform 0.5s var(--spring), opacity 0.4s, filter 0.4s;
  }
  .line:hover { opacity: 0.9; filter: none; }
  .line.past { opacity: 0.42; }
  .line.active { transform: scale(1); opacity: 1; filter: none; }
  .main, .bg { display: block; }
  /* Backing vocals: their own, smaller line under the main one. */
  .bg {
    font-size: 0.6em;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.25;
    margin-top: 6px;
  }
  .bg:only-child { margin-top: 0; }
  /* Each word carries its own gradient, so wrapped lines fill one after another. */
  .w {
    --lit: #fff;
    --dim: rgba(255, 255, 255, 0.32);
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
  .bg .w { --dim: rgba(255, 255, 255, 0.26); --lit: rgba(255, 255, 255, 0.92); }
  .active .main { filter: drop-shadow(0 0 22px color-mix(in srgb, var(--accent) 55%, transparent)); }
  .dots { color: rgba(255, 255, 255, 0.4); font-size: 24px; letter-spacing: 0.3em; }
  .active .dots { color: #fff; }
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
  .src { color: rgba(255, 255, 255, 0.5); font-size: 13px; padding: 24px 0; }
  .none { height: 100%; display: flex; flex-direction: column; justify-content: center; }
  .none .big { font-family: var(--font-display); font-size: 64px; font-weight: 800; letter-spacing: -0.03em; }
  .none p { color: rgba(255, 255, 255, 0.65); font-size: 17px; }
  .loading { padding-top: 30vh; display: flex; flex-direction: column; gap: 22px; }
  .loading .skeleton { height: 34px; }
</style>
