<script lang="ts">
  import { fly } from 'svelte/transition';
  import { toasts } from '../lib/toast.svelte';
</script>

<div class="toasts" aria-live="polite">
  {#each toasts as t (t.id)}
    <div class="toast" transition:fly={{ y: 16, duration: 280 }}>{t.text}</div>
  {/each}
</div>

<style>
  .toasts {
    position: absolute;
    left: 50%;
    bottom: calc(var(--player-h) + 34px);
    transform: translateX(-50%);
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
    pointer-events: none;
  }
  .toast {
    padding: 11px 18px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    color: #0b0b12;
    font-weight: 600;
    box-shadow: 0 14px 40px -12px rgba(0, 0, 0, 0.7);
  }
</style>
