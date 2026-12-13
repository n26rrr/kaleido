<script lang="ts" generics="T extends string | number | null">
  /** A row of options, one of them picked. */
  let { value, options, label, onpick }: { value: T; options: { value: T; label: string }[]; label: string; onpick: (v: T) => void } = $props();
</script>

<div class="choice" role="radiogroup" aria-label={label}>
  {#each options as o (o.value)}
    <button role="radio" aria-checked={o.value === value} onclick={() => onpick(o.value)}>{o.label}</button>
  {/each}
</div>

<style>
  .choice { display: flex; flex-wrap: wrap; gap: 3px; }
  button {
    height: 38px;
    padding: 0 15px;
    border-radius: min(var(--r-sm), 8px);
    background: var(--surface-hover);
    font-size: 13px;
    font-weight: 600;
    color: var(--text-2);
    white-space: nowrap;
    transition: background 0.15s, color 0.15s, border-radius 0.3s var(--spring);
  }
  button:first-child { border-top-left-radius: min(var(--r-pill), 19px); border-bottom-left-radius: min(var(--r-pill), 19px); }
  button:last-child { border-top-right-radius: min(var(--r-pill), 19px); border-bottom-right-radius: min(var(--r-pill), 19px); }
  button:hover { color: var(--text); }
  [aria-checked='true'], [aria-checked='true']:hover { background: var(--accent); color: var(--accent-ink); border-radius: min(var(--r-pill), 19px); }
</style>
