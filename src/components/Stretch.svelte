<script lang="ts">
  /**
   * A short title whose letters stretch: a wave when it appears, and around the mouse after
   * that. Uses the width range of the typeface ("Mona Stretch" in fonts.css).
   */
  let { text }: { text: string } = $props();
  const NARROW = 77;
  const WIDE = 122;
  const REACH = 150;

  const words = $derived.by(() => {
    let n = 0;
    return text.split(' ').map((w) => [...w].map((c) => ({ c, n: n++ })));
  });

  let host = $state<HTMLElement>();
  let waved = $state(false);
  $effect(() => {
    text;
    waved = false;
    const t = setTimeout(() => (waved = true), 1100 + text.length * 45);
    return () => clearTimeout(t);
  });

  function move(e: PointerEvent) {
    if (!host || document.documentElement.dataset.motion === 'off') return;
    waved = true;
    const letters = [...host.querySelectorAll<HTMLElement>('.l')];
    const near = letters.map((l) => {
      const r = l.getBoundingClientRect();
      return Math.max(0, 1 - Math.hypot(e.clientX - (r.x + r.width / 2), (e.clientY - (r.y + r.height / 2)) * 0.6) / REACH);
    });
    letters.forEach((l, i) => (l.style.fontStretch = `${NARROW + (WIDE - NARROW) * near[i] ** 1.4}%`));
  }
  function leave() {
    for (const l of host?.querySelectorAll<HTMLElement>('.l') ?? []) l.style.fontStretch = '';
  }
</script>

<span class="read">{text}</span>
<span class="stretch" class:wave={!waved} bind:this={host} aria-hidden="true" onpointermove={move} onpointerleave={leave}>
  {#each words as w, i}{#if i}{' '}{/if}<span class="word">{#each w as l (l.n)}<span class="l" style:animation-delay="{150 + l.n * 45}ms">{l.c}</span>{/each}</span>{/each}
</span>

<style>
  .read { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .stretch { font-family: 'Mona Stretch', var(--font-display); font-stretch: 77%; }
  .word { display: inline-block; white-space: nowrap; }
  .l { transition: font-stretch 0.35s var(--ease); }
  .wave .l { animation: wide 0.8s ease-in-out both; }
  @keyframes wide { 45% { font-stretch: 122%; } }
</style>
