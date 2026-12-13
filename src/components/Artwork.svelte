<script lang="ts">
  import { Heart, Music } from '@lucide/svelte';
  import { sized } from '../lib/innertube/parse';

  let {
    src,
    size = 300,
    round = false,
    radius = 'var(--r-md)',
    aspect = '1',
    alt = '',
    heart = false,
  }: { src: string; size?: number; round?: boolean; radius?: string; aspect?: string; alt?: string; /** Liked songs has a heart where other lists have a cover. */ heart?: boolean } = $props();

  let loaded = $state(false);
  const url = $derived(sized(src, size));
</script>

<div class="art" style:border-radius={round ? '50%' : radius} style:aspect-ratio={aspect}>
  {#if !loaded}<span class="none" aria-hidden="true">{#if heart}<Heart size="38%" fill="currentColor" />{:else}<Music size="34%" />{/if}</span>{/if}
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
    background: var(--tonal);
    isolation: isolate;
  }
  /* A hairline, so dark covers keep their shape on a dark page. */
  .art::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px rgb(var(--tint) / 0.08); pointer-events: none; }
  .none { position: absolute; inset: 0; display: grid; place-items: center; color: var(--on-tonal); opacity: 0.7; }
  img {
    position: relative;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.45s var(--ease);
  }
  img.loaded { opacity: 1; }
</style>
