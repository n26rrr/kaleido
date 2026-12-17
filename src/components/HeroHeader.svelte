<script lang="ts">
  import type { Snippet } from 'svelte';
  import Artwork from './Artwork.svelte';
  import Stretch from './Stretch.svelte';

  /** Big page header: artwork and title in one tonal container. */
  let {
    thumb,
    label,
    title,
    round = false,
    children,
    meta,
  }: { thumb: string; label: string; title: string; round?: boolean; children?: Snippet; meta?: Snippet } = $props();

  const size = $derived(title.length > 40 ? 'xl' : title.length > 20 ? 'xxl' : 'xxxl');
</script>

<header class="hero">
  <div class="art" class:round>
    <Artwork src={thumb} size={600} {round} radius="var(--r-xl)" />
  </div>
  <div class="text">
    <div class="label">{label}</div>
    <h1 class={size}>{#if title.trim() && title.length <= 16}<Stretch text={title} />{:else}{title}{/if}</h1>
    {#if meta}<div class="meta">{@render meta()}</div>{/if}
    {#if children}<div class="actions">{@render children()}</div>{/if}
  </div>
</header>

<style>
  .hero {
    display: flex;
    align-items: center;
    gap: clamp(22px, 4cqi, 40px);
    padding: clamp(18px, 3cqi, 30px);
    margin: 6px 0 24px;
    border-radius: min(calc(var(--r-xl) + 8px), var(--r-panel) * 1.6);
    background: var(--tonal-low);
  }
  .art {
    width: clamp(130px, 24cqi, 260px);
    flex: none;
    border-radius: var(--r-xl);
    animation: pop 0.6s var(--spring) both;
  }
  .art.round { border-radius: 50%; }
  @keyframes pop { from { transform: scale(0.9); opacity: 0; } }
  .text { min-width: 0; padding-bottom: 6px; animation: rise 0.6s var(--ease) 0.08s both; }
  .label {
    font-size: 15px;
    font-weight: 700;
    color: var(--accent-text);
  }
  h1 {
    font-weight: 750;
    line-height: 1.02;
    margin: 8px 0 14px;
    letter-spacing: -0.004em;
    text-wrap: balance;
  }
  /* Sized from the page width (container "page" = <main>), so titles fit any window. */
  h1 { overflow-wrap: break-word; hyphens: auto; }
  h1.xxxl { font-size: clamp(34px, 7cqi, 88px); }
  h1.xxl { font-size: clamp(28px, 5.2cqi, 66px); }
  h1.xl { font-size: clamp(24px, 3.7cqi, 46px); }
  .meta { color: var(--text-2); font-size: 15px; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; align-items: center; }
  @container page (max-width: 760px) {
    .meta { font-size: 14px; }
    .actions { margin-top: 16px; }
  }
  @container page (max-width: 520px) {
    .hero { flex-direction: column; align-items: flex-start; }
    .art { width: 150px; }
  }
</style>
