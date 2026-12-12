<script lang="ts">
  import { ArrowDownToLine, LoaderCircle } from '@lucide/svelte';
  import { fly } from 'svelte/transition';
  import { nameFromNotes, RELEASE_NAME, releaseLabel } from '../lib/release';
  import { installUpdate, updates } from '../lib/updates.svelte';
</script>

{#if updates.available}
  {@const v = releaseLabel(updates.available.version, updates.available.notes)}
  {@const name = nameFromNotes(updates.available.notes)}
  <div class="upd" transition:fly={{ y: 16, duration: 350 }}>
    <div class="wide">
      <div class="t">{name && name !== RELEASE_NAME ? `${name} is here` : 'Update ready'}</div>
      <div class="s">Kaleido {updates.available.version} is ready. It installs in a few seconds and reopens where you left off.</div>
      {#if updates.error}<div class="err">Couldn't install: {updates.error}</div>{/if}
      <button class="btn" disabled={updates.installing} onclick={installUpdate}>
        {#if updates.installing}<LoaderCircle size={16} class="spin" /> Updating…{:else}<ArrowDownToLine size={16} /> Update now{/if}
      </button>
    </div>
    <button class="mini" title="Update to Kaleido {v}" disabled={updates.installing} onclick={installUpdate}>
      {#if updates.installing}<LoaderCircle size={20} class="spin" />{:else}<ArrowDownToLine size={20} />{/if}
      <span class="dot"></span>
    </button>
  </div>
{/if}

<style>
  .upd { margin-top: 12px; flex: none; }
  .wide {
    color: #fff;
    padding: 14px 16px 16px;
    border-radius: var(--r-lg);
    background: linear-gradient(140deg, color-mix(in srgb, var(--brand-aqua) 30%, #14121d), color-mix(in srgb, var(--brand-violet) 40%, #14121d));
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  }
  .t { font-weight: 750; font-size: 15px; }
  .s { font-size: 12.5px; line-height: 1.45; color: rgba(255, 255, 255, 0.78); margin: 4px 0 12px; }
  .err { font-size: 12px; color: #ffb4b4; margin: -4px 0 10px; }
  .btn { height: 34px; padding: 0 14px; font-size: 13px; background: #fff; color: #0b0b12; box-shadow: none; gap: 8px; }
  .btn:disabled { opacity: 0.7; }
  .mini {
    display: none;
    position: relative;
    width: 50px; height: 50px; border-radius: var(--r-item); place-items: center;
    color: #fff;
    background: linear-gradient(140deg, color-mix(in srgb, var(--brand-aqua) 45%, #14121d), color-mix(in srgb, var(--brand-violet) 55%, #14121d));
  }
  .dot { position: absolute; top: 8px; right: 8px; width: 8px; height: 8px; border-radius: 50%; background: var(--brand-aqua); box-shadow: 0 0 0 2px #14121d; }
  :global(.rail) .wide { display: none; }
  :global(.rail) .mini { display: grid; }
</style>
