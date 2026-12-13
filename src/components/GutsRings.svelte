<script lang="ts">
  /**
   * Easter egg for the release named GUTS: four chunky silver rings next to the version
   * in Settings. Put them all on and Kaleido spills its guts. Our own drawing.
   */
  import { toast } from '../lib/toast.svelte';

  const LETTERS = ['G', 'U', 'T', 'S'];
  const PIECES = 44;
  const STARS = ['#b68cff', '#7a3ff2', '#e3d3ff', '#5a1fc4', '#ff8fd0'];

  let strip = $state<HTMLElement>();
  let layer = $state<HTMLElement>();
  let worn = $state([false, false, false, false]);
  let spilled = $state<{ id: number; size: number; letter?: string; shade: string }[]>([]);
  let flights: Animation[] = [];

  function wear(i: number) {
    if (spilled.length) return; // still falling
    worn[i] = !worn[i];
    if (worn.every(Boolean)) spill();
  }

  function spill() {
    toast('Well, that took GUTS!');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      worn = worn.map(() => false);
      return;
    }
    spilled = Array.from({ length: PIECES }, (_, id) => {
      const ring = id % 3 === 0;
      return { id, size: ring ? 40 + Math.random() * 34 : 16 + Math.random() * 30, letter: ring ? LETTERS[(id / 3) % 4] : undefined, shade: STARS[id % STARS.length] };
    });
    requestAnimationFrame(() => {
      const r = strip?.getBoundingClientRect();
      const h = innerHeight;
      const x0 = r ? r.x + r.width / 2 : innerWidth / 2;
      const y0 = r ? r.y + r.height / 2 : h / 2;
      flights = Array.from(layer?.children ?? [], (piece) => {
        // Out of the rings in every direction, mostly up, then down past the edge.
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.5;
        const force = h * (0.25 + Math.random() * 0.55);
        const x1 = x0 + Math.cos(angle) * force * 1.5;
        const y1 = y0 + Math.sin(angle) * force;
        const turn = (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 420);
        const at = (x: number, y: number, deg: number, size: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${deg}deg) scale(${size})`;
        return piece.animate(
          [
            { transform: at(x0, y0, 0, 0.1), easing: 'cubic-bezier(0.1, 0.75, 0.35, 1)' },
            { transform: at(x1, y1, turn / 2, 1), easing: 'cubic-bezier(0.6, 0, 0.85, 0.4)', offset: 0.4 },
            { transform: at(x1 + (x1 - x0) * 0.35, h + 90, turn, 1) },
          ],
          { duration: 1900 + Math.random() * 1100, delay: Math.random() * 180, fill: 'both' },
        );
      });
      void Promise.allSettled(flights.map((f) => f.finished)).then(() => {
        spilled = [];
        worn = worn.map(() => false);
      });
    });
  }

  // The page's transforms would trap a fixed layer, so it lives on <body>.
  function onBody(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        for (const f of flights) f.cancel();
        node.remove();
      },
    };
  }
</script>

<svg width="0" height="0" style="position: absolute" aria-hidden="true">
  <defs>
    <linearGradient id="guts-silver" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#ffffff" />
      <stop offset="0.45" stop-color="#c9c8d6" />
      <stop offset="0.6" stop-color="#86849b" />
      <stop offset="1" stop-color="#e9e8f2" />
    </linearGradient>
  </defs>
</svg>

{#snippet ring(letter: string)}
  <ellipse cx="20" cy="29" rx="12" ry="10.5" fill="none" stroke="#4b4960" stroke-width="6" />
  <ellipse cx="20" cy="28.4" rx="12" ry="10.5" fill="none" stroke="url(#guts-silver)" stroke-width="4.6" />
  <rect x="7.5" y="3" width="25" height="23" rx="6" fill="#4b4960" />
  <rect x="8.5" y="3.6" width="23" height="20.6" rx="5.2" fill="url(#guts-silver)" />
  <text x="20" y="20.2" text-anchor="middle" font-size="18" font-weight="800" fill="#2a1152">{letter}</text>
{/snippet}

<div class="egg" bind:this={strip} role="group" aria-label="GUTS">
  {#each LETTERS as letter, i}
    <button class:on={worn[i]} aria-label="Ring {letter}" aria-pressed={worn[i]} title={worn[i] ? undefined : 'Try it on'} onclick={() => wear(i)}>
      <svg viewBox="0 0 40 44" aria-hidden="true">{@render ring(letter)}</svg>
    </button>
  {/each}
</div>

{#if spilled.length}
  <div class="flash" use:onBody aria-hidden="true"></div>
  <div class="sky" bind:this={layer} use:onBody aria-hidden="true">
    {#each spilled as p (p.id)}
      {#if p.letter}
        <svg viewBox="0 0 40 44" width={p.size} height={p.size * 1.1}>{@render ring(p.letter)}</svg>
      {:else}
        <svg viewBox="0 0 24 24" width={p.size} height={p.size}>
          <path d="M12 1.8l2.9 6.5 7.1.8-5.3 4.8 1.5 7L12 17.4l-6.2 3.5 1.5-7L2 9.1l7.1-.8z" fill={p.shade} stroke={p.shade} stroke-width="2" stroke-linejoin="round" />
        </svg>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .egg {
    flex: none;
    align-self: center;
    display: flex;
    height: 48px;
    margin-right: -8px;
    padding: 0 5px;
    border-radius: min(13px, var(--r-item));
    background: linear-gradient(150deg, #8b53f0, #4a1aa8 70%, #2c0d6b);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14), 0 6px 18px rgba(90, 31, 196, 0.35);
  }
  @container page (max-width: 700px) { .egg { align-self: flex-start; } }
  button { display: grid; place-items: center; width: 31px; height: 48px; padding: 0; }
  button svg { width: 31px; height: 34px; opacity: 0.45; transform: translateY(-3px) scale(0.86); transition: transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1), opacity 0.2s, filter 0.2s; }
  button:hover svg, button:focus-visible svg { opacity: 0.8; transform: translateY(-5px) scale(0.92) rotate(-6deg); }
  button.on svg { opacity: 1; transform: none; filter: drop-shadow(0 0 6px rgba(227, 211, 255, 0.75)); }
  text { font-family: var(--font-ui); }
  .sky { position: fixed; inset: 0; z-index: 9999; overflow: hidden; pointer-events: none; }
  .sky svg { position: absolute; left: 0; top: 0; transform: translateY(110vh); filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.35)); }
  .flash { position: fixed; inset: 0; z-index: 9998; pointer-events: none; background: radial-gradient(circle at 50% 60%, rgba(139, 83, 240, 0.55), rgba(74, 26, 168, 0.25) 60%, transparent); animation: flash 1.5s ease-out both; }
  @keyframes flash { from { opacity: 0; } 12% { opacity: 1; } to { opacity: 0; } }
</style>
