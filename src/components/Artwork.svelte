<script lang="ts">
  import { sized } from '../lib/innertube/parse';

  let {
    src,
    size = 300,
    round = false,
    radius = 'var(--r-md)',
    aspect = '1',
    alt = '',
  }: { src: string; size?: number; round?: boolean; radius?: string; aspect?: string; alt?: string } = $props();

  let loaded = $state(false);
  const url = $derived(sized(src, size));
</script>

<div class="art" style:border-radius={round ? '50%' : radius} style:aspect-ratio={aspect}>
  {#key url}
    {#if url}
      <img
        src={url}
        {alt}
        loading="lazy"
        decoding="async"
        draggable="false"
        class:loaded
        onload={() => (loaded = true)}
        onerror={() => (loaded = false)}
      />
    {/if}
  {/key}
</div>

<style>
  .art {
    position: relative;
    width: 100%;
    overflow: hidden;
    background:
      radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--accent) 35%, transparent), transparent 60%),
      linear-gradient(135deg, #1d1b29, #121219);
    isolation: isolate;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.45s var(--ease);
  }
  img.loaded { opacity: 1; }
</style>
