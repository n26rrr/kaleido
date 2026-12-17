<script lang="ts">
  /** In place of the words during an instrumental: fills up as the next line comes closer. */
  let { p = 0, width = '96px' }: { p?: number; width?: string } = $props();
</script>

<span class="bar" style:width role="progressbar" aria-label="Instrumental" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
  <span class="fill" style:transform="scaleX({p})"></span>
</span>

<style>
  .bar {
    display: block;
    height: 4px;
    border-radius: 2px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.1);
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: currentColor;
    opacity: 0.65;
    transform-origin: left center;
  }
</style>
