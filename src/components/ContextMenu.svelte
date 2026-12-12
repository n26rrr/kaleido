<script lang="ts">
  import { tick } from 'svelte';
  import { closeMenu, menu, openDefaultMenu, type MenuItem } from '../lib/menu.svelte';
  import { nav } from '../lib/nav.svelte';
  import { ui } from '../lib/ui.svelte';

  const GAP = 8; // kept clear of the window's edges

  let el = $state<HTMLDivElement>();
  let pos = $state({ x: 0, y: 0 });
  let picked = $state(-1);
  let before: HTMLElement | null = null;

  const flat = $derived(menu.open?.groups.flat() ?? []);

  $effect(() => {
    const m = menu.open;
    if (!m) return;
    picked = -1;
    pos = { x: m.x, y: m.y };
    void tick().then(() => {
      if (!el || menu.open !== m) return;
      const { offsetWidth: w, offsetHeight: h } = el;
      // Towards the other side of the pointer when there's no room, like Windows does.
      const x = m.x + w + GAP > innerWidth ? m.x - w : m.x;
      const y = m.y + h + GAP > innerHeight ? m.y - h : m.y;
      pos = { x: Math.max(GAP, Math.min(x, innerWidth - w - GAP)), y: Math.max(GAP, Math.min(y, innerHeight - h - GAP)) };
      // A text box keeps the focus, and with it its selection.
      if (!m.text) {
        before = document.activeElement as HTMLElement | null;
        el.focus({ preventScroll: true });
      }
    });
    return () => {
      before?.focus?.({ preventScroll: true });
      before = null;
    };
  });

  $effect(() => {
    nav.index;
    closeMenu();
  });

  function run(item: MenuItem) {
    if (item.disabled) return;
    closeMenu();
    void item.run();
  }

  function step(by: number) {
    if (!flat.some((i) => !i.disabled)) return;
    let i = picked < 0 && by < 0 ? 0 : picked;
    do i = (i + by + flat.length) % flat.length;
    while (flat[i].disabled);
    picked = i;
  }

  // Ahead of the app's own shortcuts while the menu is open.
  function onKey(e: KeyboardEvent) {
    if (!menu.open) return;
    if (e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowUp') step(-1);
    else if (e.key === 'Escape' || e.key === 'Tab') closeMenu();
    else if ((e.key === 'Enter' || e.key === ' ') && flat[picked]) run(flat[picked]);
    else if (e.key === 'Enter' || e.key === ' ') closeMenu();
    else {
      if (!['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) closeMenu();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function outside(e: Event) {
    if (menu.open && !el?.contains(e.target as Node)) closeMenu();
  }
</script>

<svelte:window
  oncontextmenu={openDefaultMenu}
  onkeydowncapture={onKey}
  onpointerdowncapture={outside}
  onwheelcapture={outside}
  onblur={closeMenu}
  onresize={closeMenu}
/>

{#if menu.open}
  {@const m = menu.open}
  <div
    bind:this={el}
    id="kaleido-menu"
    class="menu"
    class:on-dark={ui.nowPlaying}
    role="menu"
    tabindex="-1"
    aria-label={m.title || 'Menu'}
    aria-activedescendant={picked >= 0 ? `kaleido-menu-${picked}` : undefined}
    style:left="{pos.x}px"
    style:top="{pos.y}px"
    onpointerleave={() => (picked = -1)}
  >
    {#if m.title}<div class="title">{m.title}</div>{/if}
    {#each m.groups as group, g}
      {#if g || m.title}<div class="line" role="separator"></div>{/if}
      {#each group as item}
        {@const i = flat.indexOf(item)}
        <button
          id="kaleido-menu-{i}"
          role="menuitem"
          tabindex="-1"
          class:picked={i === picked}
          disabled={item.disabled}
          onpointerenter={() => (picked = item.disabled ? -1 : i)}
          onmousedown={(e) => e.preventDefault()}
          onclick={() => run(item)}
        >
          <item.icon size={16} />
          <span class="label">{item.label}</span>
          {#if item.keys}<span class="keys">{item.keys}</span>{/if}
        </button>
      {/each}
    {/each}
  </div>
{/if}

<style>
  .menu {
    position: fixed;
    z-index: 70;
    min-width: 210px;
    max-width: 290px;
    max-height: calc(100vh - 16px);
    overflow-y: auto;
    padding: 6px;
    border-radius: min(16px, var(--r-panel));
    background: var(--popover);
    color: var(--text);
    box-shadow: inset 0 0 0 1px var(--line), 0 18px 50px -12px rgba(0, 0, 0, 0.6);
    outline: none;
    /* Only fades: the video makes room for the menu's final shape (see VideoStage). */
    animation: appear 0.12s ease-out;
  }
  @keyframes appear { from { opacity: 0; } }
  .title {
    padding: 6px 10px 7px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .line { height: 1px; margin: 5px 8px; background: var(--line); }
  button {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    height: 34px;
    padding: 0 10px;
    border-radius: min(10px, var(--r-item));
    font-size: 13.5px;
    font-weight: 550;
    text-align: left;
  }
  button :global(svg) { flex: none; color: var(--text-2); }
  button.picked { background: color-mix(in srgb, var(--accent) 22%, transparent); }
  button.picked :global(svg) { color: var(--text); }
  button:disabled { opacity: 0.4; cursor: default; }
  .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .keys { font-size: 12px; font-weight: 500; color: var(--text-3); }
</style>
