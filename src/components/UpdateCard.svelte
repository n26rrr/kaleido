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
      <button class="btn btn-accent" disabled={updates.installing} onclick={installUpdate}>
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
    padding: 14px 16px 16px;
    border-radius: var(--r-lg);
    background: var(--tonal);
  }
  .t { font-weight: 750; font-size: 15px; }
  .s { font-size: 12.5px; line-height: 1.45; color: var(--text-2); margin: 4px 0 12px; }
  .err { font-size: 12px; color: var(--text); margin: -4px 0 10px; }
  .btn { height: 34px; padding: 0 14px; font-size: 13px; }
  .btn:disabled { opacity: 0.7; }
  .mini {
    display: none;
    position: relative;
    width: 50px; height: 50px; border-radius: var(--r-item); place-items: center;
    background: var(--accent);
    color: var(--accent-ink);
  }
  .dot { position: absolute; top: 8px; right: 8px; width: 8px; height: 8px; border-radius: 50%; background: var(--accent-ink); }
  :global(.rail) .wide { display: none; }
  :global(.rail) .mini { display: grid; }
</style>
