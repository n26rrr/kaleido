<script lang="ts">
  import { History, House, Library, LogIn, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings } from '@lucide/svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { engine, showLogin } from '../lib/engine.svelte';
  import { openDialog } from '../lib/dialog.svelte';
  import { cardMenu, newPlaylist, openMenu } from '../lib/menu.svelte';
  import { nav } from '../lib/nav.svelte';
  import { playlists } from '../lib/playlists.svelte';
  import { settings } from '../lib/settings.svelte';
  import Artwork from './Artwork.svelte';
  import Logo from './Logo.svelte';
  import Wordmark from './Wordmark.svelte';
  import SignInCard from './SignInCard.svelte';
  import UpdateCard from './UpdateCard.svelte';

  const items = [
    { name: 'home', label: 'Home', icon: House },
    { name: 'search', label: 'Search', icon: Search },
    { name: 'library', label: 'Library', icon: Library },
    { name: 'history', label: 'History', icon: History },
  ] as const;

  // A narrow window has no room for labels, whatever was chosen.
  const narrow = new MediaQuery('max-width: 980px');
  const rail = $derived(narrow.current || settings.sidebarCollapsed);

  $effect(() => {
    nav.epoch;
    void playlists.load().catch(() => {});
  });

  function go(name: (typeof items)[number]['name']) {
    if (name === 'search') nav.go({ name: 'search', q: '' });
    else nav.go({ name });
  }
</script>

<aside class="sidebar" class:rail>
  <div class="brand" data-tauri-drag-region>
    <span class="word"><Wordmark /></span>
    <span class="mini"><Logo size={30} /></span>
    {#if !rail}
      <button class="fold" title="Hide labels (Ctrl+B)" aria-label="Collapse the side menu" onclick={() => (settings.sidebarCollapsed = true)}>
        <PanelLeftClose size={19} />
      </button>
    {/if}
  </div>

  <nav>
    {#if rail && !narrow.current}
      <button class="item" title="Show labels (Ctrl+B)" aria-label="Expand the side menu" onclick={() => (settings.sidebarCollapsed = false)}>
        <PanelLeftOpen size={20} />
      </button>
    {/if}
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
      <div class="heading">
        <span>Your playlists</span>
        <button class="add" title="New playlist" aria-label="New playlist" onclick={() => openDialog({ kind: 'create' })}><Plus size={17} /></button>
      </div>
      <div class="list" role="presentation" oncontextmenu={(e) => openMenu(e, [[newPlaylist]])}>
        {#each playlists.all as p (p.browseId ?? p.title)}
          <button
            class="pl"
            class:active={nav.route.name === 'collection' && nav.route.id === p.browseId}
            title={p.title}
            oncontextmenu={(e) => openMenu(e, cardMenu(p), p.title)}
            onclick={() => p.browseId && nav.go({ name: 'collection', id: p.browseId, seed: p })}
          >
            <span class="pa"><Artwork src={p.thumb} size={96} radius="min(8px, var(--r-item))" /></span>
            <span class="pt">
              <span class="ptitle">{p.title}</span>
              <span class="psub">{p.subtitle}</span>
            </span>
          </button>
        {/each}
      </div>
    {:else if engine.started}
      <div class="card-wide"><SignInCard /></div>
      <button class="item signin-mini" title="Sign in with Google" onclick={() => showLogin()}><LogIn size={20} /></button>
    {/if}
    <UpdateCard />
  </div>

  <div class="foot">
    <button class="item" class:active={nav.route.name === 'settings'} title="Settings (Ctrl+,)" onclick={() => nav.go({ name: 'settings' })}>
      <Settings size={20} strokeWidth={nav.route.name === 'settings' ? 2.4 : 2} />
      <span>Settings</span>
    </button>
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
    transition: width 0.28s var(--ease);
  }
  .brand {
    height: var(--topbar-h);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 4px 0 10px;
    flex: none;
    color: var(--accent-text);
  }
  .word { font-size: 29px; pointer-events: none; }
  .mini { display: none; pointer-events: none; }
  .fold {
    margin-left: auto; width: 36px; height: 36px; flex: none;
    display: grid; place-items: center;
    border-radius: var(--r-item); color: var(--text-3);
    transition: color 0.15s, background 0.15s;
  }
  .fold:hover { color: var(--text); background: var(--surface); }
  nav { display: flex; flex-direction: column; gap: 4px; margin: 8px 0 22px; }
  .item {
    flex: none;
    display: flex;
    align-items: center;
    gap: 14px;
    height: 46px;
    padding: 0 14px;
    border-radius: var(--r-item);
    font-weight: 600;
    font-size: 15px;
    color: var(--text-2);
    transition: color 0.15s, background 0.15s, border-radius 0.3s var(--spring);
  }
  .item:hover { color: var(--text); background: var(--surface); }
  .item.active {
    color: var(--on-tonal);
    background: var(--tonal);
    border-radius: min(var(--r-pill), 24px);
  }
  .section { flex: 1; min-height: 0; display: flex; flex-direction: column; padding-bottom: 12px; }
  .heading { display: flex; align-items: center; justify-content: space-between; font-size: 15px; font-weight: 700; padding: 0 4px 6px 12px; }
  .add { width: 30px; height: 30px; display: grid; place-items: center; border-radius: var(--r-item); color: var(--text-3); }
  .add:hover { color: var(--text); background: var(--surface); }
  .list { overflow-y: auto; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
  .pl { display: flex; align-items: center; gap: 12px; padding: 6px 8px; border-radius: var(--r-item); text-align: left; }
  .pl:hover { background: var(--surface); }
  .pl.active { background: var(--tonal); }
  .pa { width: 42px; flex: none; }
  .pt { min-width: 0; display: flex; flex-direction: column; }
  .ptitle { font-weight: 600; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .psub { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .signin-mini { display: none; }
  .foot { flex: none; padding: 8px 0 12px; }
  .foot .item { width: 100%; }

  /* Icons only: chosen with the button, or because the window is narrow. */
  .rail { width: 76px; padding: 0 12px; align-items: center; }
  .rail .brand { padding: 0; justify-content: center; }
  .rail .mini { display: block; }
  .rail :is(.word, .item span, .heading span, .pt, .card-wide) { display: none; }
  .rail .heading { padding: 0 0 6px; }
  .rail .add { width: 44px; height: 36px; }
  .rail nav { align-items: center; }
  .rail .item { width: 56px; height: 46px; padding: 0; justify-content: center; }
  .rail .signin-mini, .rail .signin-mini:hover {
    display: flex;
    background: var(--accent);
    color: var(--accent-ink);
  }
  .rail .section { align-items: center; width: 100%; }
  .rail .list { align-items: center; scrollbar-width: none; }
  .rail .pl { padding: 4px; }
  .rail .pa { width: 44px; }
  @media (max-height: 560px) {
    nav { margin: 0 0 4px; }
    .section { padding-bottom: 0; }
    .foot { padding: 4px 0; }
  }
</style>
