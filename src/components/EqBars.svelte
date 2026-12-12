<script lang="ts">
  let { playing = true }: { playing?: boolean } = $props();
</script>

<span class="eq" class:paused={!playing} aria-label={playing ? 'Playing' : 'Paused'}>
  <i></i><i></i><i></i>
</span>

<style>
  .eq { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; }
  i {
    width: 3px;
    height: 100%;
    background: var(--accent);
    border-radius: 2px;
    transform-origin: bottom;
    animation: bounce 0.9s ease-in-out infinite;
  }
  i:nth-child(2) { animation-delay: -0.3s; }
  i:nth-child(3) { animation-delay: -0.6s; }
  .paused i { animation-play-state: paused; transform: scaleY(0.35); }
  @keyframes bounce { 0%, 100% { transform: scaleY(0.3); } 50% { transform: scaleY(1); } }
</style>
