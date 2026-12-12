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
  .choice { display: flex; flex-wrap: wrap; gap: 3px; padding: 3px; border-radius: var(--r-item); background: rgb(var(--tint) / 0.07); }
  button {
    height: 32px;
    padding: 0 13px;
    border-radius: calc(var(--r-item) - 3px);
    font-size: 13px;
    font-weight: 600;
    color: var(--text-2);
    white-space: nowrap;
    transition: background 0.15s, color 0.15s;
  }
  button:hover { color: var(--text); }
  [aria-checked='true'], [aria-checked='true']:hover { background: var(--accent); color: var(--accent-ink); }
</style>
