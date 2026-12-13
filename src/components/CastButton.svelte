<script lang="ts">
  import { Cast } from '@lucide/svelte';
  import { cast } from '../lib/cast/cast.svelte';

  let { size = 19, named = false }: { size?: number; /** Shows where it's playing. */ named?: boolean } = $props();

  function open(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    cast.menu = cast.menu ? null : { x: r.x + r.width / 2, y: r.y > innerHeight / 2 ? r.y - 10 : r.bottom + 10 };
  }
</script>

<button
  class="icon-btn"
  class:on={cast.on || cast.connecting}
  class:busy={cast.connecting}
  class:named={named && cast.on}
  data-cast-button
  aria-haspopup="dialog"
  aria-label={cast.on ? `Playing on ${cast.on.name}` : 'Play on a speaker or TV'}
  title={cast.on ? `Playing on ${cast.on.name}` : 'Play on a speaker or TV'}
  onclick={open}
>
  <Cast {size} />
  {#if named && cast.on}<span>{cast.on.name}</span>{/if}
</button>

<style>
  .busy { animation: wait 1s ease-in-out infinite alternate; }
  @keyframes wait { to { opacity: 0.35; } }
  .named { display: inline-flex; align-items: center; gap: 8px; width: auto; max-width: 170px; padding: 0 12px; border-radius: var(--r-pill); background: var(--tonal); }
  .named span { font-size: 12.5px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .named :global(svg) { flex: none; }
  @media (max-width: 1240px) {
    .named { width: var(--icon-btn, 40px); padding: 0; justify-content: center; }
    .named span { display: none; }
  }
</style>
