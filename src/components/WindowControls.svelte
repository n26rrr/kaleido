<script lang="ts">
  import { Copy, Minus, Square, X } from '@lucide/svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { onDestroy } from 'svelte';

  const win = getCurrentWindow();
  let maximized = $state(false);
  const sync = () => win.isMaximized().then((m) => (maximized = m));
  sync();
  const un = win.onResized(sync);
  onDestroy(() => un.then((f) => f()));
</script>

<div class="win">
  <button aria-label="Minimize" onclick={() => win.minimize()}><Minus size={16} /></button>
  <button aria-label={maximized ? 'Restore' : 'Maximize'} onclick={() => win.toggleMaximize()}>
    {#if maximized}<Copy size={13} />{:else}<Square size={13} />{/if}
  </button>
  <button class="close" aria-label="Close" onclick={() => invoke('win_close')}><X size={17} /></button>
</div>

<style>
  .win { display: flex; align-self: flex-start; }
  button {
    width: 48px;
    height: 36px;
    display: grid;
    place-items: center;
    color: var(--text-2);
    transition: background 0.12s, color 0.12s;
  }
  button:hover { background: rgb(var(--tint) / 0.09); color: var(--text); }
  .close:hover { background: #e81123; color: #fff; }
</style>
