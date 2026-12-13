<script lang="ts">
  /**
   * The Kaleido mark: a music note that is also a K, as one solid shape in the
   * colour of the text around it. Same outline in tools/icon.html.
   */
  let { size = 28 }: { size?: number } = $props();
</script>

<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
  <path fill="currentColor" d="M30 17A8 8 0 0 1 38 9L42 9A8 8 0 0 1 50 17L50 26.5A4.6 4.6 0 0 0 58.6 28.8L67.7 13A8 8 0 0 1 74.6 9L82.5 9A7.2 7.2 0 0 1 88.7 19.8L73.5 46.5A7 7 0 0 0 73.5 53.4L88.7 80.1A7.2 7.2 0 0 1 82.5 91L74.6 91A8 8 0 0 1 67.7 86.9L58.6 71.1A4.6 4.6 0 0 0 50 73.5L50 83A8 8 0 0 1 42 91L13 91A8 8 0 0 1 5 83L5 71A8 8 0 0 1 13 63L22 63A8 8 0 0 0 30 55Z" />
</svg>

<style>
  svg { display: block; flex: none; }
</style>
