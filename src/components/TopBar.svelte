<script lang="ts">
  import { ChevronLeft, ChevronRight, History, Search, X } from '@lucide/svelte';
  import { api } from '../lib/innertube/api';
  import type { Card, Suggestions } from '../lib/innertube/models';
  import { nav, openCard } from '../lib/nav.svelte';
  import { recent } from '../lib/recent.svelte';
  import Artwork from './Artwork.svelte';
  import WindowControls from './WindowControls.svelte';

  type Row =
    | { kind: 'query'; query: string; typed: string; rest: string }
    | { kind: 'recent'; query: string }
    | { kind: 'item'; card: Card };

  let input = $state<HTMLInputElement>();
  let q = $state('');
  let open = $state(false);
  let found = $state.raw<Suggestions>({ queries: [], items: [] });
  let picked = $state(-1);
  let timer = 0;

  // Keep the box in sync with the route (e.g. Back to an older search).
  $effect(() => {
    const r = nav.route;
    if (r.name === 'search' && document.activeElement !== input) q = r.q;
  });

  const rows = $derived.by((): Row[] => {
    if (!q.trim()) return recent.list.slice(0, 6).map((query) => ({ kind: 'recent', query }));
    return [
      ...found.queries.slice(0, 6).map((s): Row => ({ kind: 'query', ...s })),
      ...found.items.slice(0, 4).map((card): Row => ({ kind: 'item', card })),
    ];
  });
  const firstItem = $derived(rows.findIndex((r) => r.kind === 'item'));

  const KIND: Partial<Record<Card['kind'], string>> = { album: 'Album', single: 'Single', playlist: 'Playlist' };
  /** Songs and videos say so already; artists only need the word. */
  const sub = (c: Card) => (c.kind === 'artist' ? 'Artist' : KIND[c.kind] ? [KIND[c.kind], c.subtitle].filter(Boolean).join(' • ') : c.subtitle);

  let asked = '';

  function onInput() {
    open = true;
    picked = -1;
    clearTimeout(timer);
    const typed = q.trim();
    if (typed === asked) return;
    asked = typed;
    if (!typed) return void (found = { queries: [], items: [] });
    timer = window.setTimeout(async () => {
      try {
        const s = await api.suggest(typed);
        if (q.trim() === typed) found = s;
      } catch {
        /* no suggestions: Enter still searches */
      }
    }, 120);
  }

  function search(query: string) {
    const text = query.trim();
    if (!text) return;
    q = text;
    recent.add(text);
    close();
    const route = { name: 'search' as const, q: text };
    if (nav.route.name === 'search') nav.replace(route);
    else nav.go(route);
  }

  function choose(row: Row) {
    if (row.kind === 'item') {
      if (q.trim()) recent.add(q);
      close();
      openCard(row.card);
    } else search(row.query);
  }

  function close() {
    open = false;
    picked = -1;
    input?.blur();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (open && rows.length) open = false;
      else input?.blur();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!rows.length) return;
      e.preventDefault();
      open = true;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      picked = picked + step < -1 ? rows.length - 1 : picked + step >= rows.length ? -1 : picked + step;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = open ? rows[picked] : undefined;
      if (row) choose(row);
      else search(q);
    }
  }

  export function focusSearch() {
    input?.focus();
    input?.select();
    open = true;
  }
</script>

<div class="topbar" data-tauri-drag-region>
  <div class="navbtns">
    <button class="icon-btn" aria-label="Back" disabled={!nav.canBack} onclick={() => nav.back()}><ChevronLeft size={20} /></button>
    <button class="icon-btn" aria-label="Forward" disabled={!nav.canForward} onclick={() => nav.forward()}><ChevronRight size={20} /></button>
  </div>

  <div class="find" class:open={open && rows.length > 0}>
    <label class="search">
      <Search size={17} />
      <input
        bind:this={input}
        bind:value={q}
        oninput={onInput}
        onfocus={onInput}
        onblur={() => ((open = false), (picked = -1))}
        onkeydown={onKey}
        placeholder="Search music"
        spellcheck="false"
        role="combobox"
        aria-expanded={open && rows.length > 0}
        aria-controls="kaleido-suggest"
        aria-activedescendant={picked >= 0 ? `kaleido-suggest-${picked}` : undefined}
      />
      <kbd>Ctrl K</kbd>
    </label>

    {#if open && rows.length}
      <div class="suggest" id="kaleido-suggest" role="listbox" tabindex="-1" onpointerleave={() => (picked = -1)}>
        {#if rows[0].kind === 'recent'}
          <div class="head"><span>Recent searches</span><button class="clear" onmousedown={(e) => e.preventDefault()} onclick={() => recent.clear()}>Clear</button></div>
        {/if}
        {#each rows as row, i}
          {#if i === firstItem && i > 0}<div class="line" role="separator"></div>{/if}
          <div
            id="kaleido-suggest-{i}"
            class="row"
            class:picked={i === picked}
            class:rich={row.kind === 'item'}
            role="option"
            tabindex="-1"
            aria-selected={i === picked}
            onpointerenter={() => (picked = i)}
            onmousedown={(e) => e.preventDefault()}
            onclick={() => choose(row)}
            onkeydown={() => {}}
          >
            {#if row.kind === 'item'}
              <div class="thumb"><Artwork src={row.card.thumb} size={96} round={row.card.kind === 'artist'} radius="min(8px, var(--r-sm, 8px))" /></div>
              <div class="text">
                <div class="name">{row.card.title}</div>
                <div class="sub">{sub(row.card)}</div>
              </div>
            {:else}
              {#if row.kind === 'recent'}<History size={16} />{:else}<Search size={16} />{/if}
              <span class="label">
                {#if row.kind === 'query' && row.typed}<span class="typed">{row.typed}</span><span class="more">{row.rest}</span>{:else}<span class="more">{row.query}</span>{/if}
              </span>
              {#if row.kind === 'recent'}
                <button class="forget" aria-label="Remove {row.query}" onclick={(e) => { e.stopPropagation(); recent.remove(row.query); }}><X size={15} /></button>
              {/if}
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>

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
  .find { position: relative; flex: 0 1 440px; min-width: 150px; }
  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 42px;
    padding: 0 8px 0 16px;
    border-radius: var(--r-pill);
    background: var(--field);
    color: var(--text-2);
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

  .suggest {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    width: max(100%, 380px);
    z-index: 60;
    padding: 6px;
    border-radius: min(20px, var(--r-panel));
    background: var(--popover);
    color: var(--text);
    box-shadow: inset 0 0 0 1px var(--line), 0 18px 50px -12px rgba(0, 0, 0, 0.6);
    transform-origin: top left;
    animation: drop 0.18s var(--ease);
  }
  @keyframes drop { from { opacity: 0; transform: translateY(-6px) scale(0.98); } }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px 6px; font-size: 12px; font-weight: 600; color: var(--text-3); }
  .clear { font-size: 12px; font-weight: 600; color: var(--accent-text); padding: 2px 6px; border-radius: 8px; }
  .clear:hover { background: var(--surface-hover); }
  .line { height: 1px; margin: 5px 8px; background: var(--line); }
  .row {
    display: flex;
    align-items: center;
    gap: 11px;
    min-height: 36px;
    padding: 0 10px;
    border-radius: min(12px, var(--r-item));
    font-size: 14px;
    cursor: pointer;
    transition: background 0.12s;
  }
  .row :global(svg) { flex: none; color: var(--text-2); }
  .row.picked { background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .row.rich { min-height: 54px; padding: 6px 10px; }
  .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .typed { color: var(--text-2); font-weight: 500; }
  .more { font-weight: 650; }
  .thumb { width: 42px; flex: none; }
  .text { flex: 1; min-width: 0; }
  .name, .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { font-weight: 650; }
  .sub { font-size: 12.5px; color: var(--text-2); margin-top: 2px; }
  .forget { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; opacity: 0; color: var(--text-2); }
  .row.picked .forget { opacity: 1; }
  .forget:hover { background: var(--surface-hover); color: var(--text); }

  .spacer { flex: 1 1 0; min-width: 12px; align-self: stretch; }
  @container page (max-width: 720px) {
    .topbar { gap: 10px; }
    kbd { display: none; }
    .search { height: 38px; }
  }
  @media (max-height: 680px) { .search { height: 38px; } }
</style>
