<script lang="ts">
  import { Megaphone, SkipForward } from '@lucide/svelte';
  import { fly } from 'svelte/transition';
  import { showAd } from '../lib/engine.svelte';
  import { player } from '../lib/player/player.svelte';
  import { ui } from '../lib/ui.svelte';
  import { fmtTime } from '../lib/util';

  /**
   * Says that an ad is playing, what comes after it, and whether it can be skipped yet.
   * Skipping happens on YouTube's own button: in the video when it's showing, otherwise
   * in a small window with YouTube's player.
   */
  let { floating = false }: { floating?: boolean } = $props();

  const ad = $derived(player.ad);
  const next = $derived(player.current);
  const left = $derived(ad?.d ? Math.max(0, ad.d - ad.t) : null);
  const pct = $derived(ad?.d ? Math.min(100, (ad.t / ad.d) * 100) : 0);
  const onScreen = $derived(ui.nowPlaying && player.video === 'on');
  let opened = $state(false);
  // A second ad needs its own Skip.
  $effect(() => {
    if (!ad?.skippable) opened = false;
  });
</script>

{#if ad}
  <div class="ad" class:floating class:ready={ad.skippable} transition:fly={{ y: floating ? 24 : 8, duration: 320 }}>
    <span class="icon"><Megaphone size={19} strokeWidth={2.3} /></span>
    <div class="text">
      <div class="head">
        <b>Ad{ad.of > 1 ? ` ${ad.n} of ${ad.of}` : ''}</b>
        {#if left !== null}<span class="left">{fmtTime(left)} left</span>{/if}
      </div>
      <div class="next">
        {#if opened}Press Skip in YouTube's window
        {:else if next}Then: {next.title}{/if}
      </div>
    </div>
    {#if ad.skippable && onScreen}
      <span class="wait on">Press Skip on the video</span>
    {:else if ad.skippable}
      <button class="skip" title="Opens YouTube's player so you can press its Skip button" onclick={() => { opened = true; void showAd(); }}>
        {opened ? 'Show again' : 'Skip ad'} <SkipForward size={15} fill="currentColor" />
      </button>
    {:else}
      <span class="wait">{ad.skipIn ? `Skip in ${ad.skipIn}` : 'No skip yet'}</span>
    {/if}
    <span class="line" aria-hidden="true"><span style:width="{pct}%"></span></span>
    <span class="sr" role="status">{ad.skippable ? 'You can skip the ad now' : 'An ad is playing'}</span>
  </div>
{/if}

<style>
  .ad {
    --ad: #ffc533;
    position: relative; display: flex; align-items: center; gap: 12px; width: 100%; flex: none;
    padding: 10px 12px 13px; border-radius: min(18px, var(--r-panel)); overflow: hidden;
    background: #1d1808; color: #fff;
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ad) 45%, transparent);
  }
  .floating {
    position: absolute; z-index: 26; left: 50%; bottom: calc(var(--player-h) + 26px); margin-left: calc(min(430px, 100vw - 28px) / -2);
    width: min(430px, calc(100vw - 28px));
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ad) 45%, transparent), 0 22px 50px -14px rgba(0, 0, 0, 0.75);
  }
  .icon { width: 38px; height: 38px; flex: none; display: grid; place-items: center; border-radius: min(12px, var(--r-item)); background: var(--ad); color: #1d1500; }
  .text { flex: 1; min-width: 0; }
  .head { display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
  .head b { font-size: 15px; font-weight: 750; color: var(--ad); }
  .left { font-size: 13px; color: rgba(255, 255, 255, 0.75); font-variant-numeric: tabular-nums; }
  .next { margin-top: 1px; font-size: 13px; color: rgba(255, 255, 255, 0.75); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .wait {
    flex: none; padding: 8px 14px; border-radius: var(--r-pill); font-size: 13px; font-weight: 650; white-space: nowrap;
    font-variant-numeric: tabular-nums; background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.75);
  }
  .wait.on { background: var(--ad); color: #1d1500; }
  .skip {
    flex: none; display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: var(--r-pill);
    font-size: 14px; font-weight: 750; white-space: nowrap; background: var(--ad); color: #1d1500;
    animation: pop 0.45s var(--spring), ring 1.6s 0.45s ease-out 3;
  }
  .skip:hover { filter: brightness(1.1); }
  .line { position: absolute; inset: auto 0 0; height: 3px; background: rgba(255, 255, 255, 0.12); }
  .line span { display: block; height: 100%; background: var(--ad); transition: width 0.25s linear; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @keyframes pop { from { transform: scale(0.7); } }
  @keyframes ring { from { box-shadow: 0 0 0 0 rgba(255, 197, 51, 0.6); } to { box-shadow: 0 0 0 14px rgba(255, 197, 51, 0); } }
</style>
