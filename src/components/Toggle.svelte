<script lang="ts">
  import { Check } from '@lucide/svelte';
  let { checked, label, onchange }: { checked: boolean; label: string; onchange: (on: boolean) => void } = $props();
</script>

<button class="toggle" role="switch" aria-checked={checked} aria-label={label} onclick={() => onchange(!checked)}><span>{#if checked}<Check size={14} strokeWidth={3} />{/if}</span></button>

<style>
  .toggle {
    width: 52px;
    height: 32px;
    flex: none;
    display: flex;
    align-items: center;
    padding: 0 4px;
    border-radius: min(var(--r-pill), 16px);
    background: var(--surface-hover);
    box-shadow: inset 0 0 0 2px var(--text-3);
    transition: background 0.2s, box-shadow 0.2s;
  }
  span {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: min(var(--r-pill), 12px);
    background: var(--text-2);
    color: var(--accent);
    transform: scale(0.67);
    transition: transform 0.3s var(--spring), background 0.2s;
  }
  [aria-checked='true'] { background: var(--accent); box-shadow: none; }
  [aria-checked='true'] span { background: var(--accent-ink); transform: translateX(20px); }
  .toggle:active span { scale: 1.12; }
</style>
