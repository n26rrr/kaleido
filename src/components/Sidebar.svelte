<script lang="ts">
  import { House, Library, LogIn, Search } from '@lucide/svelte';
  import { engine, showLogin } from '../lib/engine.svelte';
  import { api } from '../lib/innertube/api';
  import type { Card } from '../lib/innertube/models';
  import { nav } from '../lib/nav.svelte';
  import Artwork from './Artwork.svelte';
  import Logo from './Logo.svelte';
  import SignInCard from './SignInCard.svelte';
  import UpdateCard from './UpdateCard.svelte';

  const items = [
    { name: 'home', label: 'Home', icon: House },
    { name: 'search', label: 'Search', icon: Search },
    { name: 'library', label: 'Library', icon: Library },
  ] as const;

  let playlists = $state<Card[]>([]);
  $effect(() => {
    nav.epoch;
    if (engine.ready && engine.loggedIn) api.library('playlists').then((p) => (playlists = p)).catch(() => (playlists = []));
    else playlists = [];
  });

  function go(name: (typeof items)[number]['name']) {
    if (name === 'search') nav.go({ name: 'search', q: '' });
    else nav.go({ name });
  }
</script>

<aside class="sidebar">
  <div class="brand" data-tauri-drag-region>
    <Logo size={30} />
    <span class="word" data-tauri-drag-region>kaleido</span>
  </div>

  <nav>
    {#each items as it}
      {@const active = nav.route.name === it.name}
      <button class="item" class:active title={it.label} onclick={() => go(it.name)}>
        <it.icon size={20} strokeWidth={active ? 2.4 : 2} />
        <span>{it.label}</span>
      </button>
    {/each}
  </nav>

  <div class="section">
    {#if engine.loggedIn}
      <div class="heading">Your playlists</div>
      <div class="list">
        {#each playlists as p}
          <button
            class="pl"
            class:active={nav.route.name === 'collection' && nav.route.id === p.browseId}
            title={p.title}
            onclick={() => p.browseId && nav.go({ name: 'collection', id: p.browseId, seed: p })}
          >
            <span class="pa"><Artwork src={p.thumb} size={96} radius="8px" /></span>
            <span class="pt">
              <span class="ptitle">{p.title}</span>
              <span class="psub">{p.subtitle}</span>
            </span>
          </button>
        {/each}
      </div>
    {:else if engine.ready}
      <div class="card-wide"><SignInCard /></div>
      <button class="item signin-mini" title="Sign in with Google" onclick={() => showLogin()}><LogIn size={20} /></button>
    {/if}
    <UpdateCard />
  </div>
</aside>

<style>
  .sidebar {
    width: var(--sidebar-w);
    flex: none;
    display: flex;
    flex-direction: column;
    padding: 0 14px;
    min-height: 0;
  }
  .brand {
    height: var(--topbar-h);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 10px;
    flex: none;
  }
  .brand :global(svg) { pointer-events: none; filter: drop-shadow(0 0 10px rgba(139, 92, 255, 0.45)); }
  .word { font-family: var(--font-display); font-weight: 800; font-size: 23px; letter-spacing: -0.045em; line-height: 1; padding-bottom: 2px; }
  nav { display: flex; flex-direction: column; gap: 4px; margin: 8px 0 22px; }
  .item {
    display: flex;
    align-items: center;
    gap: 14px;
    height: 46px;
    padding: 0 14px;
    border-radius: 14px;
    font-weight: 600;
    font-size: 15px;
    color: var(--text-2);
    transition: color 0.15s, background 0.15s;
  }
  .item:hover { color: var(--text); background: var(--surface); }
  .item.active {
    color: var(--text);
    background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 26%, transparent), transparent);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .section { flex: 1; min-height: 0; display: flex; flex-direction: column; padding-bottom: 12px; }
  .heading { font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-3); padding: 0 12px 10px; }
  .list { overflow-y: auto; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
  .pl { display: flex; align-items: center; gap: 12px; padding: 6px 8px; border-radius: 12px; text-align: left; }
  .pl:hover { background: var(--surface); }
  .pl.active { background: var(--surface-hover); }
  .pa { width: 42px; flex: none; }
  .pt { min-width: 0; display: flex; flex-direction: column; }
  .ptitle { font-weight: 600; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .psub { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .signin-mini { display: none; }

  /* Icon rail for narrow windows. */
  @media (max-width: 980px) {
    .sidebar { padding: 0 12px; align-items: center; }
    .brand { padding: 0; justify-content: center; }
    .word, .item span, .heading, .pt, .card-wide { display: none; }
    nav { align-items: center; }
    .item { width: 50px; height: 50px; padding: 0; justify-content: center; }
    .item.active { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--accent) 70%, transparent); background: color-mix(in srgb, var(--accent) 22%, transparent); }
    .signin-mini {
      display: flex;
      color: var(--text);
      background: linear-gradient(140deg, color-mix(in srgb, var(--accent) 55%, #15131f), color-mix(in srgb, var(--accent-2) 55%, #15131f));
    }
    .section { align-items: center; width: 100%; }
    .list { align-items: center; scrollbar-width: none; }
    .pl { padding: 4px; }
    .pa { width: 44px; }
  }
</style>
