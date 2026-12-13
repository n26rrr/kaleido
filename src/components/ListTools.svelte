<script lang="ts">
  import { ArrowDownNarrowWide, ArrowUpNarrowWide, Check, ChevronDown, Search, X } from '@lucide/svelte';
  import { fade } from 'svelte/transition';

  /** Search box + sort menu above a list. */
  let {
    query = $bindable(''),
    sortKey,
    desc,
    options,
    placeholder,
    status = '',
    onsort,
  }: {
    query?: string;
    sortKey: string;
    desc: boolean;
    options: { key: string; label: string; asc: string; desc: string }[];
    placeholder: string;
    status?: string;
    onsort: (key: string, desc: boolean) => void;
  } = $props();

  let input = $state<HTMLInputElement>();
  let box = $state<HTMLDivElement>();
  let open = $state(false);
  const current = $derived(options.find((o) => o.key === sortKey) ?? options[0]);

  function onKey(e: KeyboardEvent) {
    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      input?.focus();
      input?.select();
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      open = false;
    }
  }
</script>

<svelte:window onkeydowncapture={onKey} onclick={(e) => { if (open && !box?.contains(e.target as Node)) open = false; }} />

<div class="tools">
  <label class="find">
    <Search size={16} />
    <input
      bind:this={input}
      bind:value={query}
      {placeholder}
      spellcheck="false"
      aria-label={placeholder}
      onkeydown={(e) => { if (e.key === 'Escape') { if (query) query = ''; else input?.blur(); } }}
    />
    {#if query}<button class="clear" aria-label="Clear" onclick={() => { query = ''; input?.focus(); }}><X size={14} /></button>{/if}
  </label>
  <div class="status" aria-live="polite">{status}</div>
  <div class="sort" bind:this={box}>
    <button class="pill" class:on={sortKey !== options[0].key} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>
      {current.label}<ChevronDown size={15} />
    </button>
    <button
      class="pill dir"
      title={desc ? current.desc : current.asc}
      aria-label="Order: {desc ? current.desc : current.asc}"
      onclick={() => onsort(current.key, !desc)}
    >
      {#if desc}<ArrowUpNarrowWide size={17} />{:else}<ArrowDownNarrowWide size={17} />{/if}
      <span>{desc ? current.desc : current.asc}</span>
    </button>
    {#if open}
      <div class="menu" role="menu" transition:fade={{ duration: 110 }}>
        {#each options as o (o.key)}
          <button
            role="menuitemradio"
            aria-checked={o.key === sortKey}
            class:active={o.key === sortKey}
            onclick={() => { open = false; onsort(o.key, o.key === sortKey ? desc : false); }}
          >
            <span>{o.label}</span>
            {#if o.key === sortKey}<Check size={16} />{/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .tools {
    position: relative;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin: 0 0 16px;
  }
  .find {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 0 1 320px;
    min-width: 180px;
    height: 40px;
    padding: 0 10px 0 14px;
    border-radius: var(--r-pill);
    color: var(--text-2);
    background: var(--surface-hover);
    cursor: text;
  }
  .find:focus-within { box-shadow: inset 0 0 0 2px var(--accent); color: var(--text); }
  input { flex: 1; min-width: 0; background: none; border: 0; outline: none; font-size: 14px; color: var(--text); }
  input::placeholder { color: var(--text-3); }
  .clear { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: var(--text-2); }
  .clear:hover { background: var(--surface-hover); color: var(--text); }
  .status { color: var(--text-3); font-size: 13px; flex: 1 1 auto; }
  .sort { position: relative; display: flex; gap: 8px; }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 40px;
    padding: 0 14px;
    border-radius: var(--r-pill);
    background: var(--tonal);
    color: var(--on-tonal);
    font-weight: 600;
    font-size: 13.5px;
    white-space: nowrap;
  }
  .dir { border-radius: min(var(--r-item), 13px); }
  .pill:hover { background: var(--tonal-hover); }
  .pill.on { background: var(--accent); color: var(--accent-ink); }
  .menu {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    min-width: 210px;
    padding: 6px;
    border-radius: var(--r-md);
    background: var(--popover);
    box-shadow: 0 24px 50px -16px rgba(0, 0, 0, 0.6), 0 0 0 1px var(--line);
  }
  .menu button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 10px 12px;
    border-radius: calc(var(--r-md) - 5px);
    font-weight: 550;
    text-align: left;
  }
  .menu button:hover { background: var(--surface-hover); }
  .menu .active { color: var(--accent-text); }
  @container page (max-width: 640px) {
    .find { flex: 1 1 100%; }
    .dir span { display: none; }
  }
</style>
