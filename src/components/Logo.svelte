<script lang="ts">
  /**
   * The Kaleido mark: three prism shards turned 40° apart. Where they overlap they
   * add up like light, the way colours do in a kaleidoscope. Brand colours are
   * fixed (the rest of the app follows the music). Keep in sync with tools/icon.html.
   */
  let { size = 28, spin = false }: { size?: number; spin?: boolean } = $props();
  const uid = Math.random().toString(36).slice(2, 8);
  const SHARDS = [
    { from: '#9D6BFF', to: '#6A3DF0', dir: [0, 0, 1, 1] },
    { from: '#FF7A9E', to: '#FF4F6E', dir: [1, 0, 0, 1] },
    { from: '#21D8B8', to: '#FFC15C', dir: [0, 1, 1, 0] },
  ];
</script>

<svg viewBox="0 0 100 100" width={size} height={size} class:spin aria-hidden="true">
  <defs>
    {#each SHARDS as s, i}
      <linearGradient id="k{uid}{i}" x1={s.dir[0]} y1={s.dir[1]} x2={s.dir[2]} y2={s.dir[3]}>
        <stop offset="0" stop-color={s.from} /><stop offset="1" stop-color={s.to} />
      </linearGradient>
    {/each}
  </defs>
  <g class="shards">
    {#each SHARDS as _, i}
      <path d="M50 18 L77.7 66 L22.3 66 Z" fill="url(#k{uid}{i})" stroke="url(#k{uid}{i})" transform="rotate({i * 40} 50 50)" />
    {/each}
  </g>
</svg>

<style>
  svg { display: block; flex: none; overflow: visible; }
  .shards { isolation: isolate; transform-origin: 50px 50px; }
  path { mix-blend-mode: screen; stroke-linejoin: round; stroke-width: 9; }
  .spin .shards { animation: turn 8s linear infinite; }
  @keyframes turn { to { transform: rotate(360deg); } }
</style>
