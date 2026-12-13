<script lang="ts">
  import { ChevronDown, Heart, ListMusic, MicVocal, PictureInPicture2, Volume1, Volume2, VolumeX } from '@lucide/svelte';
  import { currentMenu, openMenu } from '../lib/menu.svelte';
  import { openMini } from '../lib/mini.svelte';
  import { nav, openArtist } from '../lib/nav.svelte';
  import { isLiked, toggleLike } from '../lib/likes.svelte';
  import { player } from '../lib/player/player.svelte';
  import { ui } from '../lib/ui.svelte';
  import Artwork from './Artwork.svelte';
  import CastButton from './CastButton.svelte';
  import Controls from './Controls.svelte';
  import Progress from './Progress.svelte';
  import Slider from './Slider.svelte';

  const t = $derived(player.current);
  const liked = $derived(isLiked(t));
  let preMute = 80;
  function toggleMute() {
    if (player.volume > 0) { preMute = player.volume; player.setVolume(0); }
    else player.setVolume(preMute || 60);
  }
</script>

<footer class="bar" class:empty={!t} class:ad={player.ad} oncontextmenu={(e) => openMenu(e, currentMenu(), t?.title)}>
  <div class="left">
    {#if t}
      <button class="art" aria-label="Open Now Playing" onclick={() => (ui.nowPlaying = !ui.nowPlaying)}>
        <Artwork src={t.thumb} size={160} radius="var(--r-item)" />
        <span class="expand"><ChevronDown size={18} style="transform: rotate(180deg)" /></span>
      </button>
      <div class="meta">
        <div class="title">{t.title}</div>
        <div class="artists">
          {#if player.ad}<span class="after">Plays after the ad</span>{:else}
          {#each t.artists as a, i}
            <button class="link" onclick={() => openArtist(a)}>{a.name}</button>{i < t.artists.length - 1 ? ', ' : ''}
          {/each}
          {#if t.album?.id}
            <span class="dot">·</span><button class="link" onclick={() => nav.go({ name: 'collection', id: t.album!.id! })}>{t.album.name}</button>
          {/if}
          {/if}
        </div>
      </div>
      <button class="icon-btn" class:on={liked} aria-label="Like" onclick={() => toggleLike(t)}>
        <Heart size={18} fill={liked ? 'currentColor' : 'none'} />
      </button>
    {:else}
      <div class="idle">Pick something to play ✦</div>
    {/if}
  </div>

  <div class="center">
    <Controls />
    <Progress resting={ui.nowPlaying} />
  </div>

  <div class="right">
    <button class="icon-btn" class:on={ui.nowPlaying} aria-label="Lyrics" title="Lyrics" disabled={!t} onclick={() => (ui.nowPlaying = !ui.nowPlaying)}>
      <MicVocal size={18} />
    </button>
    <button class="icon-btn" class:on={ui.queue} aria-label="Queue" title="Queue" onclick={() => (ui.queue = !ui.queue)}>
      <ListMusic size={19} />
    </button>
    <CastButton named />
    <button class="icon-btn" aria-label="Mini player" title="Mini player (Ctrl+M)" disabled={!t} onclick={() => openMini()}>
      <PictureInPicture2 size={18} />
    </button>
    <button class="icon-btn" aria-label="Mute" onclick={toggleMute}>
      {#if player.volume === 0}<VolumeX size={19} />{:else if player.volume < 50}<Volume1 size={19} />{:else}<Volume2 size={19} />{/if}
    </button>
    <div class="vol">
      <Slider label="Volume" value={player.volume} max={100} step={1} oninput={(v) => player.setVolume(v)} />
    </div>
  </div>
</footer>

<style>
  .bar {
    position: relative;
    z-index: 20;
    height: var(--player-h);
    margin: 0 14px 14px;
    padding: 0 20px 0 18px;
    display: grid;
    grid-template-columns: minmax(220px, 1fr) minmax(360px, 1.3fr) minmax(220px, 1fr);
    align-items: center;
    gap: 20px;
    border-radius: var(--r-panel);
    background: var(--bar);
  }
  .bar.ad { box-shadow: 0 0 0 1.5px rgb(255 197 51 / 0.5); }
  .left { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .art { position: relative; width: 60px; flex: none; border-radius: var(--r-item); }
  .expand {
    position: absolute; inset: 0; display: grid; place-items: center; border-radius: var(--r-item);
    background: rgba(0, 0, 0, 0.45); opacity: 0; transition: opacity 0.15s; color: #fff;
  }
  .art:hover .expand { opacity: 1; }
  .meta { min-width: 0; }
  .title { font-weight: 700; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .artists { font-size: 13px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
  .dot { margin: 0 5px; color: var(--text-3); }
  .idle { color: var(--text-2); font-weight: 500; }
  .center { display: flex; flex-direction: column; gap: 5px; align-items: center; min-width: 0; }
  .right { display: flex; align-items: center; justify-content: flex-end; gap: 4px; }
  .vol { width: 110px; margin-left: 4px; }

  @media (max-width: 1100px) {
    .bar { grid-template-columns: minmax(0, 1fr) minmax(300px, 1.2fr) minmax(0, 1fr); gap: 14px; }
    .vol { width: 80px; }
  }
  @media (max-width: 900px) {
    .bar { grid-template-columns: minmax(0, 1fr) minmax(260px, 1.3fr) auto; margin: 0 10px 10px; padding: 0 14px; border-radius: min(22px, var(--r-panel)); }
    .vol { display: none; }
    .dot, .artists .dot ~ .link { display: none; }
  }
  @media (max-width: 760px) {
    .bar { grid-template-columns: minmax(0, 1fr) minmax(230px, 1.4fr) auto; gap: 10px; }
    .left > .icon-btn { display: none; }
    .art { width: 50px; }
    .right { gap: 0; }
  }
  @media (max-height: 680px) {
    .art { width: 52px; }
    .center { gap: 2px; }
  }
</style>
