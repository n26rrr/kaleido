<script lang="ts">
  import type { Snippet } from 'svelte';
  import { sized } from '../lib/innertube/parse';
  import { css, DEFAULT_PALETTE, extractPalette, type Palette } from '../lib/theme/palette';
  import Artwork from './Artwork.svelte';

  /** Big, colourful page header: gradient taken from the page's own artwork. */
  let {
    thumb,
    label,
    title,
    round = false,
    children,
    meta,
  }: { thumb: string; label: string; title: string; round?: boolean; children?: Snippet; meta?: Snippet } = $props();

  let pal = $state<Palette>(DEFAULT_PALETTE);
  $effect(() => {
    const url = sized(thumb, 200);
    extractPalette(url).then((p) => (pal = p));
  });

  const size = $derived(title.length > 40 ? 'xl' : title.length > 20 ? 'xxl' : 'xxxl');
</script>

<header class="hero" style:--h1={css(pal.accent)} style:--h2={css(pal.second)} style:--h3={css(pal.deep)}>
  <div class="glow"></div>
  <div class="art" class:round>
    <Artwork src={thumb} size={600} {round} radius="var(--r-xl)" />
  </div>
  <div class="text">
    <div class="label">{label}</div>
    <h1 class={size}>{title}</h1>
    {#if meta}<div class="meta">{@render meta()}</div>{/if}
    {#if children}<div class="actions">{@render children()}</div>{/if}
  </div>
</header>

<style>
  .hero {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 36px;
    padding: 56px var(--gutter) 36px;
    margin: calc(-1 * var(--topbar-h)) calc(-1 * var(--gutter)) 28px;
    padding-top: calc(var(--topbar-h) + 48px);
    isolation: isolate;
  }
  .glow {
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
      radial-gradient(70% 90% at 15% 10%, color-mix(in srgb, var(--h1) var(--hero-glow), transparent), transparent 70%),
      radial-gradient(60% 80% at 85% 0%, color-mix(in srgb, var(--h2) calc(var(--hero-glow) * 0.8), transparent), transparent 70%),
      linear-gradient(180deg, color-mix(in srgb, var(--h3) var(--hero-deep), transparent), transparent);
    mask-image: linear-gradient(180deg, #000 55%, transparent);
    transition: background 0.8s;
  }
  .art {
    width: clamp(130px, 24cqi, 260px);
    flex: none;
    border-radius: var(--r-xl);
    box-shadow: 0 40px 70px -30px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.06);
    animation: pop 0.6s var(--spring) both;
  }
  .art.round { border-radius: 50%; }
  @keyframes pop { from { transform: scale(0.9); opacity: 0; } }
  .text { min-width: 0; padding-bottom: 6px; animation: rise 0.6s var(--ease) 0.08s both; }
  .label {
    font-size: 13px;
    font-weight: 750;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: color-mix(in srgb, var(--hero-text) 85%, transparent);
  }
  h1 {
    font-weight: 800;
    line-height: 0.95;
    margin: 10px 0 16px;
    letter-spacing: -0.035em;
    text-wrap: balance;
    text-shadow: var(--hero-shadow);
  }
  /* Sized from the page width (container "page" = <main>), so titles fit any window. */
  h1 { overflow-wrap: break-word; hyphens: auto; }
  h1.xxxl { font-size: clamp(36px, 8.2cqi, 112px); }
  h1.xxl { font-size: clamp(30px, 6.2cqi, 84px); }
  h1.xl { font-size: clamp(26px, 4.4cqi, 58px); }
  .meta { color: color-mix(in srgb, var(--hero-text) 82%, transparent); font-size: 15px; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; align-items: center; }
  @container page (max-width: 760px) {
    .hero { gap: 22px; padding-top: calc(var(--topbar-h) + 28px); padding-bottom: 24px; }
    .meta { font-size: 14px; }
    .actions { margin-top: 16px; }
  }
  @container page (max-width: 520px) {
    .hero { flex-direction: column; align-items: flex-start; }
    .art { width: 150px; }
  }
</style>
