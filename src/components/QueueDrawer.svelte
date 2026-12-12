<script lang="ts">
  import { X } from '@lucide/svelte';
  import { fly } from 'svelte/transition';
  import { player } from '../lib/player/player.svelte';
  import { ui } from '../lib/ui.svelte';
  import TrackRow from './TrackRow.svelte';

  const upcoming = $derived(player.order.slice(player.pos + 1));
</script>

<aside class="drawer" class:on-dark={ui.nowPlaying} transition:fly={{ x: 380, duration: 380, opacity: 1 }}>
  <header>
    <h2>Queue</h2>
    <button class="icon-btn" aria-label="Close queue" onclick={() => (ui.queue = false)}><X size={18} /></button>
  </header>
  <div class="body">
    {#if player.current}
      <div class="label">Now playing</div>
      <TrackRow track={player.current} compact onplay={() => player.toggle()} />
      <div class="label">Up next · {upcoming.length}</div>
      {#each upcoming as qi (qi)}
        <TrackRow track={player.queue[qi]} compact queued={qi} onplay={() => player.jumpTo(qi)} />
      {:else}
        <p class="empty">Nothing queued. Add songs with the ⊕ buttons.</p>
      {/each}
    {:else}
      <p class="empty">Your queue is empty. Play anything to get started.</p>
    {/if}
  </div>
</aside>

<style>
  .drawer {
    position: absolute;
    top: 44px; /* clear the window buttons */
    right: 14px;
    bottom: calc(var(--player-h) + 24px);
    width: min(380px, calc(100vw - 28px));
    z-index: 25;
    display: flex;
    flex-direction: column;
    border-radius: var(--r-panel);
    background: var(--drawer);
    backdrop-filter: blur(30px) saturate(160%);
    box-shadow: 0 0 0 1px rgb(var(--tint) / 0.07), -20px 0 60px -20px rgba(0, 0, 0, 0.7);
  }
  .drawer.on-dark { z-index: 45; } /* above Now Playing */
  header { display: flex; align-items: center; justify-content: space-between; padding: 20px 18px 8px 24px; }
  h2 { font-size: 26px; font-weight: 800; }
  .body { overflow-y: auto; padding: 0 10px 16px; }
  .label { font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-3); padding: 16px 12px 8px; }
  .empty { color: var(--text-3); padding: 8px 12px; }
</style>
