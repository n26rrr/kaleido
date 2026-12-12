<script lang="ts">
  import { LogIn } from '@lucide/svelte';
  import { showLogin } from '../lib/engine.svelte';

  let { big = false }: { big?: boolean } = $props();
</script>

<div class="signin" class:big>
  <div class="blob"></div>
  <h3>{big ? 'Your music lives here' : 'Make it yours'}</h3>
  <p>Sign in with your Google account to get your mixes, library, playlists and likes.</p>
  <button class="btn btn-accent" onclick={() => showLogin()}><LogIn size={17} /> Sign in</button>
</div>

<style>
  .signin {
    position: relative;
    overflow: hidden;
    padding: 18px;
    border-radius: var(--r-lg);
    background: linear-gradient(140deg, color-mix(in srgb, var(--accent) 40%, #15131f), color-mix(in srgb, var(--accent-2) 45%, #15131f));
    isolation: isolate;
    color: #fff;
  }
  .blob {
    position: absolute; width: 160px; height: 160px; right: -50px; top: -60px; z-index: -1;
    background: radial-gradient(circle, color-mix(in srgb, var(--accent-3) 80%, transparent), transparent 70%);
    filter: blur(10px);
  }
  h3 { font-size: 18px; font-weight: 750; }
  p { font-size: 12.5px; line-height: 1.45; color: rgba(255, 255, 255, 0.8); margin: 6px 0 14px; }
  .btn { height: 38px; padding: 0 16px; font-size: 13px; background: #fff; color: #0b0b12; box-shadow: none; }
  .big { padding: 48px; max-width: 640px; border-radius: var(--r-xl); }
  .big h3 { font-size: 44px; font-weight: 800; letter-spacing: -0.03em; }
  .big p { font-size: 16px; margin: 12px 0 24px; max-width: 420px; }
  .big .blob { width: 360px; height: 360px; right: -80px; top: -120px; }
  .big .btn { height: 48px; padding: 0 26px; font-size: 15px; }
</style>
