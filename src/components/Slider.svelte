<script lang="ts">
  /** Range slider with a gradient fill; `onchange` fires on release, `oninput` while dragging. */
  let {
    value,
    max = 100,
    step = 0.1,
    label,
    oninput,
    onchange,
  }: { value: number; max?: number; step?: number; label: string; oninput?: (v: number) => void; onchange?: (v: number) => void } = $props();

  const pct = $derived(max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0);
</script>

<input
  type="range"
  min="0"
  {max}
  {step}
  {value}
  aria-label={label}
  style:--pct="{pct}%"
  oninput={(e) => oninput?.(Number(e.currentTarget.value))}
  onchange={(e) => onchange?.(Number(e.currentTarget.value))}
/>

<style>
  input {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 18px;
    background: transparent;
    cursor: pointer;
    margin: 0;
  }
  input::-webkit-slider-runnable-track {
    height: 5px;
    border-radius: 5px;
    background: linear-gradient(90deg, var(--accent), var(--accent-2) var(--pct), rgb(var(--tint) / 0.16) var(--pct));
    transition: height 0.15s;
  }
  input:hover::-webkit-slider-runnable-track { height: 7px; }
  input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -4.5px;
    border-radius: 50%;
    background: var(--knob);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
    transform: scale(0);
    transition: transform 0.2s var(--spring);
  }
  input:hover::-webkit-slider-thumb { transform: scale(1); margin-top: -3.5px; }
</style>
