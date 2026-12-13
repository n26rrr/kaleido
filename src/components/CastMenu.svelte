<script lang="ts">
  import { Check, Laptop, LoaderCircle, RotateCw, Speaker, Tv } from '@lucide/svelte';
  import { tick } from 'svelte';
  import { cast, lookAround, type CastDevice } from '../lib/cast/cast.svelte';
  import { player } from '../lib/player/player.svelte';
  import { ui } from '../lib/ui.svelte';

  /** Where to play: this PC, or a speaker or TV found on the network. */
  const GAP = 10;
  let el = $state<HTMLDivElement>();
  let h = $state(0);
  const W = 300;

  const at = $derived(cast.menu);
  const x = $derived(at ? Math.max(GAP, Math.min(at.x - W / 2, innerWidth - W - GAP)) : 0);
  const y = $derived(at ? Math.max(GAP, at.y > innerHeight / 2 ? at.y - h : at.y) : 0);

  $effect(() => {
    if (!cast.menu) return;
    const before = document.activeElement as HTMLElement | null;
    void lookAround();
    void tick().then(() => el?.focus({ preventScroll: true }));
    return () => before?.focus?.({ preventScroll: true });
  });

  const close = () => (cast.menu = null);

  async function pick(d: CastDevice | null) {
    if (cast.connecting) return;
    if (!d) {
      close();
      return player.castStop();
    }
    if (cast.on?.id === d.id) return close();
    await player.castTo(d);
    if (cast.on?.id === d.id) close();
  }

  function outside(e: Event) {
    const t = e.target as HTMLElement;
    if (cast.menu && !el?.contains(t) && !t.closest?.('[data-cast-button]')) close();
  }
  function onKey(e: KeyboardEvent) {
    if (!cast.menu) return;
    const rows = [...(el?.querySelectorAll<HTMLElement>('button.row') ?? [])];
    const i = rows.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') rows[(i + 1) % rows.length]?.focus();
    else if (e.key === 'ArrowUp') rows[(i - 1 + rows.length) % rows.length]?.focus();
    else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab') return e.stopPropagation();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
</script>

<svelte:window onkeydowncapture={onKey} onpointerdowncapture={outside} onresize={close} />

{#snippet row(d: CastDevice | null)}
  {@const here = d ? cast.on?.id === d.id : !cast.on}
  {@const busy = !!d && cast.connecting?.id === d.id}
  {@const Icon = !d ? Laptop : d.video ? Tv : Speaker}
  <button class="row" class:here aria-pressed={here} disabled={!!cast.connecting && !busy} onclick={() => pick(d)}>
    <Icon size={18} />
    <span class="text">
      <span class="name">{d ? d.name : 'This PC'}</span>
      {#if busy}<span class="sub">Connecting…</span>{:else if d}<span class="sub">{d.group ? 'Speaker group' : d.model}</span>{/if}
    </span>
    {#if busy}<LoaderCircle size={16} class="spin" />{:else if here}<Check size={17} />{/if}
  </button>
{/snippet}

{#if at}
  <div
    bind:this={el}
    bind:offsetHeight={h}
    id="kaleido-cast"
    class="menu"
    class:on-dark={ui.nowPlaying}
    role="dialog"
    tabindex="-1"
    aria-label="Play on"
    style:left="{x}px"
    style:top="{y}px"
    style:width="{W}px"
  >
    <div class="head">
      <h3>Play on</h3>
      <button class="again" aria-label="Look again" title="Look again" disabled={cast.looking} onclick={lookAround}>
        <RotateCw size={14} class={cast.looking ? 'spin' : ''} />
      </button>
    </div>
    {@render row(null)}
    {#each cast.devices as d (d.id)}{@render row(d)}{/each}
    {#if !cast.devices.length}
      <p>{cast.looking ? 'Looking for speakers and TVs…' : 'No Google Cast devices found. They need to be on, and on the same Wi-Fi as this PC.'}</p>
    {/if}
  </div>
{/if}

<style>
  .menu {
    position: fixed;
    z-index: 70;
    max-height: calc(100vh - 20px);
    overflow-y: auto;
    padding: 8px;
    border-radius: min(18px, var(--r-panel));
    background: var(--popover);
    color: var(--text);
    box-shadow: inset 0 0 0 1px var(--line), 0 18px 50px -12px rgba(0, 0, 0, 0.6);
    outline: none;
    animation: appear 0.12s ease-out;
  }
  @keyframes appear { from { opacity: 0; } }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 4px 4px 6px 12px; }
  h3 { font-size: 15px; font-weight: 750; }
  .again { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; color: var(--text-2); }
  .again:hover { background: rgb(var(--tint) / 0.08); }
  .row {
    display: flex;
    align-items: center;
    gap: 13px;
    width: 100%;
    min-height: 48px;
    padding: 6px 12px;
    border-radius: min(12px, var(--r-item));
    text-align: left;
  }
  .row:hover, .row:focus-visible { background: rgb(var(--tint) / 0.07); }
  .row:disabled { opacity: 0.45; }
  .row :global(svg) { flex: none; color: var(--text-2); }
  .row.here { background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .row.here :global(svg) { color: var(--text); }
  .text { flex: 1; min-width: 0; display: grid; }
  .name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sub { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 4px 12px 8px; font-size: 12.5px; line-height: 1.45; color: var(--text-3); }
</style>
