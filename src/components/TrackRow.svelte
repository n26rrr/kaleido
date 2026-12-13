<script lang="ts">
  import { Clapperboard, Heart, ListEnd, ListPlus, Play } from '@lucide/svelte';
  import type { Track } from '../lib/innertube/models';
  import { openMenu, trackMenu, type TrackPlace } from '../lib/menu.svelte';
  import { nav, openArtist } from '../lib/nav.svelte';
  import { isLiked, toggleLike } from '../lib/likes.svelte';
  import { player } from '../lib/player/player.svelte';
  import { fmtTime } from '../lib/util';
  import Artwork from './Artwork.svelte';
  import EqBars from './EqBars.svelte';

  let {
    track,
    index,
    onplay,
    showArt = true,
    showAlbum = false,
    compact = false,
    queued,
    remove,
  }: { track: Track; index?: number; onplay: () => void; showArt?: boolean; showAlbum?: boolean; compact?: boolean; } & TrackPlace = $props();

  const active = $derived(player.current?.videoId === track.videoId);
  const liked = $derived(isLiked(track));
  // Without a number, the cover itself is the play button.
  const numbered = $derived(index !== undefined || !showArt);
</script>

<div class="row" class:active class:compact class:album={showAlbum} class:noart={!showArt} class:bare={!numbered} ondblclick={onplay} oncontextmenu={(e) => openMenu(e, trackMenu(track, onplay, { queued, remove }), track.title)} role="row" tabindex="-1">
  {#if numbered}<div class="num">
    {#if active}
      <EqBars playing={player.playing} />
    {:else}
      {#if index !== undefined}<span class="n">{index}</span>{/if}
      <button class="p" aria-label="Play {track.title}" onclick={onplay}><Play size={16} fill="currentColor" strokeWidth={0} /></button>
    {/if}
  </div>{/if}
  {#if showArt}
    <div class="thumb">
      <Artwork src={track.thumb} size={120} radius="min(12px, var(--r-item))" />
      {#if !numbered}
        <button class="over" aria-label="Play {track.title}" onclick={onplay}>{#if active}<EqBars playing={player.playing} />{:else}<Play size={18} fill="currentColor" strokeWidth={0} />{/if}</button>
      {/if}
    </div>
  {/if}
  <div class="main">
    <div class="title">{track.title}</div>
    <div class="artists">
      {#if track.isVideo}<span class="mv" title="Music video"><Clapperboard size={13} /></span>{/if}
      {#each track.artists as a, i}
        <button class="link" onclick={() => openArtist(a)}>{a.name}</button>{i < track.artists.length - 1 ? ', ' : ''}
      {/each}
      {#if track.plays && !showAlbum}<span class="plays"> · {track.plays}</span>{/if}
    </div>
  </div>
  {#if showAlbum}
    <div class="albumcol">
      {#if track.album}
        {#if track.album.id}
          <button class="link" onclick={() => nav.go({ name: 'collection', id: track.album!.id! })}>{track.album.name}</button>
        {:else}{track.album.name}{/if}
      {/if}
    </div>
  {/if}
  <div class="end">
    <div class="actions">
      <button class="icon-btn sm" class:on={liked} aria-label="Like" onclick={() => toggleLike(track)}>
        <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
      </button>
      <button class="icon-btn sm" aria-label="Play next" title="Play next" onclick={() => player.playNext(track)}><ListPlus size={17} /></button>
      <button class="icon-btn sm" aria-label="Add to queue" title="Add to queue" onclick={() => player.enqueue(track)}><ListEnd size={17} /></button>
    </div>
    <div class="dur">{track.duration ? fmtTime(track.duration) : ''}</div>
  </div>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: 36px 52px minmax(0, 1fr) 52px;
    align-items: center;
    gap: 14px;
    padding: 8px 14px;
    margin-bottom: 4px;
    border-radius: var(--r-md);
    background: var(--surface);
    transition: background 0.15s;
    content-visibility: auto;
    contain-intrinsic-size: auto 68px;
  }
  .row.noart { grid-template-columns: 36px minmax(0, 1fr) 52px; }
  .row.album { grid-template-columns: 36px 52px minmax(0, 1.4fr) minmax(0, 1fr) 52px; }
  .row.album.noart { grid-template-columns: 36px minmax(0, 1.4fr) minmax(0, 1fr) 52px; }
  .row.compact { contain-intrinsic-size: auto 56px; padding: 6px 10px; gap: 12px; grid-template-columns: 28px 44px minmax(0, 1fr) 0; }
  .row.bare { padding-left: 8px; grid-template-columns: 52px minmax(0, 1fr) 52px; }
  .row.bare.album { grid-template-columns: 52px minmax(0, 1.4fr) minmax(0, 1fr) 52px; }
  .row.bare.compact { grid-template-columns: 44px minmax(0, 1fr) 0; }
  .row.compact .dur { display: none; }
  .row:hover { background: var(--surface-hover); }
  .end { position: relative; align-self: stretch; display: flex; align-items: center; justify-content: flex-end; }
  .row.active { background: var(--tonal); }
  .num { display: grid; place-items: center; color: var(--text-3); font-variant-numeric: tabular-nums; position: relative; height: 32px; }
  .num .p { position: absolute; inset: 0; display: none; place-items: center; color: var(--text); }
  .row:hover .num .n { visibility: hidden; }
  .row:hover .num .p { display: grid; }
  .num:not(:has(.n)) .p { display: grid; opacity: 0; }
  .row:hover .num .p { opacity: 1; }
  .thumb { position: relative; width: 52px; }
  .over { position: absolute; inset: 0; display: grid; place-items: center; border-radius: min(12px, var(--r-item)); background: rgba(0, 0, 0, 0.5); color: #fff; opacity: 0; transition: opacity 0.15s; }
  .row:hover .over, .active .over, .over:focus-visible { opacity: 1; }
  .compact .thumb { width: 44px; }
  .main { min-width: 0; }
  .title { font-weight: 600; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .active .title { color: var(--accent-text); }
  .artists, .albumcol { color: var(--text-2); font-size: 13px; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .albumcol { margin: 0; }
  .albumcol .link { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; text-align: left; }
  .plays { color: var(--text-3); }
  .mv { display: inline-block; vertical-align: -2px; margin-right: 5px; color: var(--text-3); }
  /* Hover actions float over the end of the title instead of reserving width. */
  .actions {
    position: absolute;
    right: calc(100% + 4px);
    top: 50%;
    translate: 0 -50%;
    display: flex;
    gap: 2px;
    padding-left: 18px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s;
  }
  /* …and the text underneath makes room by fading out. */
  .row:hover > :is(.album > .albumcol, .row:not(.album) > .main) { mask-image: linear-gradient(90deg, #000 calc(100% - 128px), transparent calc(100% - 104px)); }
  .row.compact:hover > .main { mask-image: linear-gradient(90deg, #000 calc(100% - 116px), transparent calc(100% - 92px)); }
  .row:hover .actions { opacity: 1; pointer-events: auto; }
  .compact .actions { right: 0; }
  .icon-btn.sm { width: 32px; height: 32px; }
  .dur { color: var(--text-3); font-variant-numeric: tabular-nums; text-align: right; font-size: 13px; }
  /* Narrow pages: drop the album column, tighten the row. */
  @container page (max-width: 640px) {
    .row, .row.album { grid-template-columns: 28px 46px minmax(0, 1fr) 46px; gap: 10px; padding: 7px 10px; }
    .row.noart, .row.album.noart { grid-template-columns: 28px minmax(0, 1fr) 46px; }
    .row.bare, .row.bare.album { grid-template-columns: 46px minmax(0, 1fr) 46px; }
    .row.album .albumcol { display: none; }
    .row.album:hover > .main { mask-image: linear-gradient(90deg, #000 calc(100% - 122px), transparent calc(100% - 98px)); }
    .thumb { width: 46px; }
    .title { font-size: 14px; }
  }
</style>
