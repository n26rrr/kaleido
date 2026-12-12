<script lang="ts">
  import { ChevronLeft, ChevronRight, Search } from '@lucide/svelte';
  import { nav } from '../lib/nav.svelte';
  import WindowControls from './WindowControls.svelte';

  let input = $state<HTMLInputElement>();
  let q = $state('');
  let timer = 0;

  // Keep the box in sync with the route (e.g. Back to an older search).
  $effect(() => {
    const r = nav.route;
    if (r.name === 'search' && document.activeElement !== input) q = r.q;
  });

  function onInput() {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const route = { name: 'search' as const, q: q.trim() };
      if (nav.route.name === 'search') nav.replace(route);
      else nav.go(route);
    }, 280);
  }

  export function focusSearch() {
    input?.focus();
    input?.select();
  }
</script>

<div class="topbar" data-tauri-drag-region>
  <div class="navbtns">
    <button class="icon-btn" aria-label="Back" disabled={!nav.canBack} onclick={() => nav.back()}><ChevronLeft size={20} /></button>
    <button class="icon-btn" aria-label="Forward" disabled={!nav.canForward} onclick={() => nav.forward()}><ChevronRight size={20} /></button>
  </div>

  <label class="search">
    <Search size={17} />
    <input
      bind:this={input}
      bind:value={q}
      oninput={onInput}
      onkeydown={(e) => e.key === 'Escape' && input?.blur()}
      placeholder="Search music"
      spellcheck="false"
    />
    <kbd>Ctrl K</kbd>
  </label>

  <div class="spacer" data-tauri-drag-region></div>
  <WindowControls />
</div>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 15;
    height: var(--topbar-h);
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 0 0 calc(var(--gutter) - 10px);
  }
  .navbtns { display: flex; gap: 4px; flex: none; }
  .topbar :global(.win) { flex: none; }
  .navbtns .icon-btn { background: var(--nav-btn); color: var(--text); }
  .navbtns .icon-btn:hover { background: color-mix(in srgb, var(--nav-btn) 80%, var(--text)); }
  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 0 1 440px;
    min-width: 150px;
    height: 42px;
    padding: 0 8px 0 16px;
    border-radius: var(--r-pill);
    background: var(--field);
    backdrop-filter: blur(20px);
    color: var(--text-2);
    box-shadow: inset 0 0 0 1px rgb(var(--tint) / 0.06);
    transition: background 0.2s, box-shadow 0.2s;
    cursor: text;
  }
  .search:focus-within { background: var(--field-focus); box-shadow: inset 0 0 0 2px var(--accent); color: var(--text); }
  input { flex: 1; min-width: 0; background: none; border: 0; outline: none; font-size: 14.5px; color: var(--text); }
  input::placeholder { color: var(--text-3); }
  kbd {
    font: 600 11px var(--font-ui);
    color: var(--text-3);
    padding: 4px 8px;
    border-radius: var(--r-pill);
    background: rgb(var(--tint) / 0.07);
  }
  .spacer { flex: 1 1 0; min-width: 12px; align-self: stretch; }
  @container page (max-width: 720px) {
    .topbar { gap: 10px; }
    kbd { display: none; }
    .search { height: 38px; }
  }
  @media (max-height: 680px) { .search { height: 38px; } }
</style>
