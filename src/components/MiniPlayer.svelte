<script lang="ts">
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { Heart, Maximize2, MicVocal } from '@lucide/svelte';
  import { onDestroy, untrack } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { isLiked, toggleLike } from '../lib/likes.svelte';
  import { breakProgress, singingAt, singingTimes, splitLyric, wordFill, type LyricLine } from '../lib/lyrics';
  import { listenFor, lyricTime } from '../lib/lyricshift.svelte';
  import BreakBar from './BreakBar.svelte';
  import { closeMini, skipFromMini, toggleMiniLyrics } from '../lib/mini.svelte';
  import { player } from '../lib/player/player.svelte';
  import { settings } from '../lib/settings.svelte';
  import { trackLyrics } from '../lib/tracklyrics';
  import Artwork from './Artwork.svelte';
  import Controls from './Controls.svelte';
  import Progress from './Progress.svelte';

  const t = $derived(player.current);
  const liked = $derived(isLiked(t));

  let lines = $state.raw<LyricLine[] | null>(null);
  let status = $state<'loading' | 'ok' | 'none'>('loading');
  let active = $state(-1);
  let progress = $state(0);
  let pause = $state(0);

  const times = $derived(singingTimes(lines ?? []));
  // The music video has its own lyrics: the words come at other times.
  const soundingId = $derived((player.sounding ?? player.current)?.videoId);

  $effect(() => {
    const id = soundingId;
    const song = untrack(() => player.current);
    const now = untrack(() => player.sounding ?? player.current);
    if (!id || !song || !now || !settings.miniLyrics) return;
    lines = null;
    active = -1;
    status = 'loading';
    void trackLyrics(now, song).then((l) => {
      if (soundingId !== id) return;
      lines = l?.synced?.length ? l.synced : null;
      status = lines ? 'ok' : 'none';
    });
  });

  // While these lyrics are up, listen for the singing to line them up.
  $effect(() => listenFor(soundingId, lines ?? []));

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (!lines || !settings.miniLyrics) return;
    const t = lyricTime();
    ({ active, progress } = singingAt(lines, times, t));
    pause = active < 0 || !lines[active].text ? breakProgress(lines, active, t) : 0;
  };
  raf = requestAnimationFrame(tick);
  onDestroy(() => cancelAnimationFrame(raf));

  const parts = $derived(splitLyric(lines?.[active]?.text ?? ''));
  const words = $derived(parts.main.length ? parts.main : parts.bg);

  // Anything that isn't a button moves the window; a double click brings the full one back.
  function grab(e: MouseEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input')) return;
    e.preventDefault();
    if (e.detail === 2) void closeMini();
    else if (e.detail === 1) void getCurrentWindow().startDragging();
  }
</script>

<div class="miniplayer" role="presentation" onmousedown={grab} oncontextmenu={(e) => e.preventDefault()} in:fade={{ duration: 180 }}>
  <header>
    <button class="art" title="Open Now Playing" aria-label="Open Now Playing" disabled={!t} onclick={() => closeMini({ nowPlaying: true })}>
      <Artwork src={t?.thumb ?? ''} size={160} radius="min(18px, var(--r-item))" />
    </button>
    <div class="meta">
      <div class="title" title={t?.title}>{t?.title ?? 'Nothing playing'}</div>
      <div class="artists">{player.ad ? 'Plays after the ad' : (t?.artists.map((a) => a.name).join(', ') ?? '')}</div>
    </div>
    <button class="icon-btn full" aria-label="Back to the full window" title="Back to the full window (Ctrl+M)" onclick={() => closeMini()}><Maximize2 size={17} /></button>
  </header>

  {#if settings.miniLyrics}
    <div class="lyric">
      {#if status === 'none'}
        <p class="quiet">No synced lyrics for this one</p>
      {:else if words.length && !player.ad}
        {#key active}
          <p in:fly={{ y: 10, duration: 260 }}>{#each words as w}<span class="w" style:--p={settings.lyricsKaraoke ? wordFill(w, progress, parts.total) : 1}>{w.text}</span>{' '}{/each}</p>
        {/key}
      {:else if status === 'ok'}
        <div class="pausebar" in:fade={{ duration: 200 }}><BreakBar p={pause} width="72px" /></div>
      {/if}
    </div>
  {/if}

  <Progress onskip={skipFromMini} />

  <div class="row">
    <button class="icon-btn" class:on={liked} aria-label="Like" aria-pressed={liked} title="Like" disabled={!t} onclick={() => t && toggleLike(t)}><Heart size={19} fill={liked ? 'currentColor' : 'none'} /></button>
    <Controls mini />
    <button class="icon-btn" class:on={settings.miniLyrics} aria-label="Lyrics" aria-pressed={settings.miniLyrics} title={settings.miniLyrics ? 'Hide lyrics' : 'Show lyrics'} onclick={toggleMiniLyrics}><MicVocal size={19} /></button>
  </div>
</div>

<style>
  /* The height is set in mini.svelte.ts: 180, plus 68 for the lyrics. */
  .miniplayer {
    position: absolute; inset: 0; z-index: 90; overflow: hidden; cursor: default;
    display: flex; flex-direction: column; gap: 10px; padding: 12px;
    background: linear-gradient(var(--bar), var(--bar)), var(--bg);
  }
  header { display: flex; align-items: center; gap: 12px; height: 64px; flex: none; }
  .art { width: 64px; flex: none; border-radius: min(18px, var(--r-item)); transition: transform 0.3s var(--spring); }
  .art:active { transform: scale(0.94); }
  .meta { flex: 1; min-width: 0; }
  .title { font-size: 16px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .artists { margin-top: 2px; font-size: 13.5px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .full { flex: none; align-self: flex-start; }
  .lyric {
    flex: none; height: 58px; display: flex; align-items: center; padding: 0 14px; overflow: hidden;
    border-radius: min(18px, var(--r-item)); background: var(--tonal-low);
  }
  .lyric p {
    font-size: 16px; font-weight: 700; line-height: 1.3; letter-spacing: 0;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden;
  }
  .lyric .quiet { font-size: 14px; font-weight: 500; letter-spacing: 0; color: var(--text-3); }
  .pausebar { color: var(--text); }
  .pausebar :global(.bar) { background: rgb(var(--tint) / 0.1); }
  .w {
    color: transparent;
    background: linear-gradient(90deg, var(--text) calc(var(--p) * 115% - 15%), var(--text-3) calc(var(--p) * 115%));
    -webkit-background-clip: text; background-clip: text;
  }
  .row { display: flex; align-items: center; gap: 8px; }
  .row .icon-btn { flex: none; }
</style>
