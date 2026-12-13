<script lang="ts">
  import { LogIn } from '@lucide/svelte';
  import { showLogin } from '../lib/engine.svelte';

  let { big = false }: { big?: boolean } = $props();
</script>

<div class="signin" class:big>
  <h3>{big ? 'Your music lives here' : 'Make it yours'}</h3>
  <p>Sign in with your Google account to get your mixes, library, playlists and likes.</p>
  <button class="btn btn-accent" onclick={() => showLogin()}><LogIn size={17} /> Sign in</button>
</div>

<style>
  .signin {
    padding: 18px;
    border-radius: var(--r-lg);
    background: var(--tonal);
  }
  h3 { font-size: 18px; font-weight: 750; }
  p { font-size: 12.5px; line-height: 1.45; color: var(--text-2); margin: 6px 0 14px; }
  .btn { height: 38px; padding: 0 16px; font-size: 13px; }
  .big { padding: 48px; max-width: 640px; border-radius: var(--r-xl); }
  .big h3 { font-size: 40px; line-height: 1.1; }
  .big p { font-size: 16px; margin: 12px 0 24px; max-width: 420px; }
  .big .btn { height: 48px; padding: 0 26px; font-size: 15px; }
</style>
