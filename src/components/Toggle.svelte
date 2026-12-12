<script lang="ts">
  let { checked, label, onchange }: { checked: boolean; label: string; onchange: (on: boolean) => void } = $props();
</script>

<button class="toggle" role="switch" aria-checked={checked} aria-label={label} onclick={() => onchange(!checked)}><span></span></button>

<style>
  .toggle {
    width: 46px;
    height: 27px;
    flex: none;
    padding: 3px;
    border-radius: var(--r-pill);
    background: rgb(var(--tint) / 0.2);
    transition: background 0.2s;
  }
  span {
    display: block;
    width: 21px;
    height: 21px;
    border-radius: var(--r-pill);
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
    transition: transform 0.25s var(--spring);
  }
  [aria-checked='true'] { background: var(--accent); }
  [aria-checked='true'] span { transform: translateX(19px); }
</style>
