<script lang="ts">
  /**
   * Easter egg for the release named Graduation: a cap over a sunset sky, next to the
   * version in Settings. Click it and the class throws its caps. Our own drawing.
   */
  import { toast } from '../lib/toast.svelte';

  const CAPS = 26;
  const SHADES = ['#5a5fe0', '#8a4be0', '#d2489f', '#4a3fb8'];
  const TASSELS = ['#ffd23f', '#ff5fa2', '#ff9a4d', '#5fd4ff'];

  let sky = $state<HTMLElement>();
  let thrown = $state<{ id: number; size: number; shade: string; tassel: string }[]>([]);
  let flights: Animation[] = [];

  async function toss() {
    if (thrown.length) return; // one throw at a time
    toast('Congratulations, graduate!');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    thrown = Array.from({ length: CAPS }, (_, id) => ({ id, size: 34 + Math.random() * 42, shade: SHADES[id % SHADES.length], tassel: TASSELS[id % TASSELS.length] }));
    await Promise.resolve();
    requestAnimationFrame(() => {
      const w = innerWidth, h = innerHeight;
      flights = Array.from(sky?.children ?? [], (cap, i) => {
        const x = ((i + Math.random()) / CAPS) * w;
        const drift = (Math.random() - 0.5) * w * 0.25;
        const top = h * (0.06 + Math.random() * 0.4);
        const turn = (Math.random() < 0.5 ? -1 : 1) * (200 + Math.random() * 400);
        const at = (px: number, py: number, deg: number) => `translate(${px}px, ${py}px) rotate(${deg}deg)`;
        return cap.animate(
          [
            { transform: at(x, h + 90, 0), easing: 'cubic-bezier(0.15, 0.7, 0.4, 1)' },
            { transform: at(x + drift / 2, top, turn / 2), easing: 'cubic-bezier(0.6, 0, 0.85, 0.35)', offset: 0.45 },
            { transform: at(x + drift, h + 90, turn) },
          ],
          { duration: 2200 + Math.random() * 1100, delay: Math.random() * 350, fill: 'both' },
        );
      });
      void Promise.allSettled(flights.map((f) => f.finished)).then(() => (thrown = []));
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

{#snippet cap(shade: string, tassel: string)}
  <path d="M19 31v9.5c0 5.5 26 5.5 26 0V31L32 37.5z" fill={shade} style="filter: brightness(0.72)" />
  <path d="M32 15.5 56 27 32 38.5 8 27z" fill={shade} stroke={shade} stroke-width="2" stroke-linejoin="round" />
  <path d="M32 15.5 56 27 32 38.5z" fill="#fff" opacity="0.1" />
  <path d="M32 27 50 30.5V41" fill="none" stroke={tassel} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M50 40l3 8.5h-6z" fill={tassel} stroke={tassel} stroke-width="1.5" stroke-linejoin="round" />
  <circle cx="32" cy="27" r="2.2" fill={tassel} />
{/snippet}

<button class="egg" onclick={toss} aria-label="Graduation" title="Graduation">
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <linearGradient id="grad-sky" x1="0" y1="0" x2="0.25" y2="1">
        <stop offset="0" stop-color="#5a35b8" />
        <stop offset="0.55" stop-color="#d2489f" />
        <stop offset="1" stop-color="#ff9a56" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" fill="url(#grad-sky)" />
    <g fill="#ffd9ec">
      <path opacity="0.28" d="M-4 22a6 6 0 0 1 9-5 8 8 0 0 1 14 2 5 5 0 0 1 2 9H-4z" />
      <path opacity="0.4" d="M70 66H26a7 7 0 0 1 4-12 10 10 0 0 1 18-3 8 8 0 0 1 13 1h9z" />
      <path opacity="0.55" d="M-4 66V56a9 9 0 0 1 15-2 7 7 0 0 1 11 5 5 5 0 0 1 2 7z" />
    </g>
    <path d="M53 7.5l1.3 3.2 3.2 1.3-3.2 1.3L53 16.5l-1.3-3.2L48.5 12l3.2-1.3z" fill="#fff6c9" />
    <g class="cap"><g transform="translate(5.5 4) rotate(-13 32 30) scale(0.84)">{@render cap('#1f1d55', '#ffd23f')}</g></g>
  </svg>
</button>

{#if thrown.length}
  <div class="sky" bind:this={sky} use:onBody aria-hidden="true">
    {#each thrown as c (c.id)}
      <svg viewBox="0 0 64 64" width={c.size} height={c.size}>{@render cap(c.shade, c.tassel)}</svg>
    {/each}
  </div>
{/if}

<style>
  .egg {
    flex: none;
    width: 44px; height: 44px;
    margin-right: -8px;
    padding: 0;
    border-radius: min(13px, var(--r-item));
    overflow: hidden;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14), 0 6px 18px rgba(210, 72, 159, 0.28);
    transition: transform 0.25s var(--spring, ease);
  }
  .egg svg { display: block; width: 100%; height: 100%; }
  .egg:active { transform: scale(0.93); }
  .cap { transform-origin: 32px 32px; transition: transform 0.45s cubic-bezier(0.3, 1.6, 0.5, 1); }
  .egg:hover .cap, .egg:focus-visible .cap { transform: translateY(-5px) rotate(9deg); }
  .sky { position: fixed; inset: 0; z-index: 9999; overflow: hidden; pointer-events: none; }
  .sky svg { position: absolute; left: 0; top: 0; transform: translateY(110vh); filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.35)); }
</style>
