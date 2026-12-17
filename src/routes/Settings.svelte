<script lang="ts">
  import Stretch from '../components/Stretch.svelte';
  import { getVersion } from '@tauri-apps/api/app';
  import { nameFromNotes, RELEASE_NAME } from '../lib/release';
  import { invoke } from '@tauri-apps/api/core';
  import { Check, ExternalLink, LoaderCircle, LogIn, LogOut } from '@lucide/svelte';
  import { onDestroy, type Snippet } from 'svelte';
  import Choice from '../components/Choice.svelte';
  import GutsRings from '../components/GutsRings.svelte';
  import Toggle from '../components/Toggle.svelte';
  import { openDialog } from '../lib/dialog.svelte';
  import { discord } from '../lib/discord.svelte';
  import { engine, showLogin, signOut } from '../lib/engine.svelte';
  import { api } from '../lib/innertube/api';
  import type { Account } from '../lib/innertube/models';
  import { player } from '../lib/player/player.svelte';
  import { startTour } from '../lib/tour.svelte';
  import { settings, type VideoQuality } from '../lib/settings.svelte';
  import { css } from '../lib/theme/palette';
  import { THEMES } from '../lib/theme/themes';
  import { toast } from '../lib/toast.svelte';
  import { checkNow, installUpdate, updates } from '../lib/updates.svelte';

  const open = (place: string) => invoke('open_place', { place }).catch((e) => toast(String(e)));

  // Account
  let account = $state<Account | undefined>();
  let confirming = $state(false);
  let signingOut = $state(false);
  $effect(() => {
    account = undefined;
    if (engine.ready && engine.loggedIn) api.account().then((a) => (account = a)).catch(() => {});
  });
  function doSignOut() {
    if (!confirming) { confirming = true; return; }
    confirming = false;
    signingOut = true;
    signOut().catch((e) => toast(`Couldn't sign out: ${e}`));
    setTimeout(() => (signingOut = false), 15_000);
  }

  // Windows
  let autostart = $state(false);
  void invoke<boolean>('autostart_get').then((on) => (autostart = on)).catch(() => {});
  async function setAutostart(on: boolean) {
    try {
      autostart = await invoke<boolean>('autostart_set', { on });
    } catch (e) {
      toast(`Windows wouldn't change that: ${e}`);
    }
  }

  // Sleep timer
  let now = $state(Date.now());
  const tick = setInterval(() => (now = Date.now()), 1000);
  onDestroy(() => clearInterval(tick));
  let sleepPick = $state<number | 'track' | null>(player.sleepAfterTrack ? 'track' : null);
  const sleepValue = $derived(player.sleepAfterTrack ? 'track' : player.sleepAt ? sleepPick : null);
  const sleepNote = $derived.by(() => {
    if (player.sleepAfterTrack) return 'Stops when this song ends.';
    if (!player.sleepAt) return 'Stop the music after a while.';
    const s = Math.max(0, Math.round((player.sleepAt - now) / 1000));
    return `Stops in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.`;
  });

  let version = $state('');
  void getVersion().then((v) => (version = v));

  const QUALITY: { value: VideoQuality; label: string }[] = [
    { value: 'auto', label: 'Auto' },
    { value: 'hd2160', label: '4K' },
    { value: 'hd1440', label: '1440p' },
    { value: 'hd1080', label: '1080p' },
    { value: 'hd720', label: '720p' },
    { value: 'large', label: '480p' },
    { value: 'small', label: '240p' },
  ];
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: v === 1 ? 'Normal' : `${v}×` }));
  const KEYS: [string, string][] = [
    ['Space', 'Play or pause'],
    ['← / →', 'Back or forward 5 seconds'],
    ['Ctrl + ← / →', 'Previous or next song'],
    ['Ctrl + ↑ / ↓', 'Volume'],
    ['Ctrl + K', 'Search'],
    ['Ctrl + F', 'Search in a playlist'],
    ['L', 'Now Playing and lyrics'],
    ['F', 'Full-screen video'],
    ['Q', 'Queue'],
    ['Ctrl + B', 'Side menu labels on or off'],
    ['Ctrl + M', 'Mini player and back'],
    ['Ctrl + ,', 'Settings'],
  ];
</script>

{#snippet row(title: string, note: string, control: Snippet, art?: Snippet)}
  <div class="row">
    {#if art}{@render art()}{/if}
    <div class="what"><div class="t">{title}</div>{#if note}<div class="n">{note}</div>{/if}</div>
    <div class="ctl">{@render control()}</div>
  </div>
{/snippet}

<div class="settings rise">
  <h1><Stretch text="Settings" /></h1>

  <section>
    <h2>Account</h2>
    <div class="panel">
      <div class="row">
        {#if engine.loggedIn}
          {#if account?.photo}<img class="face" src={account.photo} alt="" referrerpolicy="no-referrer" />{/if}
          <div class="what">
            <div class="t">{account?.name ?? 'Signed in'}</div>
            <div class="n">{account?.detail || 'Your mixes, library and likes come from this YouTube Music account.'}</div>
          </div>
          <div class="ctl">
            <button class="btn btn-ghost" onclick={() => open('google-account')}>Manage <ExternalLink size={15} /></button>
            <button class="btn btn-ghost" class:danger={confirming} disabled={signingOut} onclick={doSignOut} onblur={() => (confirming = false)}>
              {#if signingOut}<LoaderCircle size={16} class="spin" /> Signing out…{:else}<LogOut size={16} /> {confirming ? 'Sure? Sign out' : 'Sign out'}{/if}
            </button>
          </div>
        {:else}
          <div class="what">
            <div class="t">Not signed in</div>
            <div class="n">Sign in with Google to get your mixes, library, playlists and likes.</div>
          </div>
          <div class="ctl"><button class="btn btn-accent" disabled={!engine.started} onclick={() => showLogin()}><LogIn size={16} /> Sign in</button></div>
        {/if}
      </div>
    </div>
  </section>

  <section>
    <h2>Appearance</h2>
    <div class="themes" role="radiogroup" aria-label="Theme">
      {#each THEMES as t (t.id)}
        <button
          class="theme"
          role="radio"
          aria-checked={settings.theme === t.id}
          style:--p-bg={t.preview.bg}
          style:--p-text={t.preview.text}
          style:--p-1={css(t.palette.accent)}
          style:--p-2={css(t.palette.second)}
          style:--p-3={css(t.palette.third)}
          onclick={() => (settings.theme = t.id)}
        >
          <span class="tile">
            <span class="aa">Aa</span>
            <span class="dots"><i></i><i></i><i></i></span>
            <span class="barline"><b></b></span>
            {#if settings.theme === t.id}<span class="tick"><Check size={14} strokeWidth={3} /></span>{/if}
          </span>
          <span class="t">{t.name}</span>
          <span class="n">{t.blurb}</span>
        </button>
      {/each}
    </div>
    <div class="panel">
      {#snippet accentCtl()}
        {#if settings.accent === 'custom'}
          <input class="colour" type="color" aria-label="Your colour" bind:value={settings.customAccent} />
        {/if}
        <Choice label="Accent colour" value={settings.accent} onpick={(v) => (settings.accent = v)}
          options={[{ value: 'theme', label: 'Theme' }, { value: 'music', label: 'Album art' }, { value: 'custom', label: 'My own' }]} />
      {/snippet}
      {@render row('Accent colour', settings.accent === 'music' ? 'Changes with every song.' : settings.accent === 'theme' ? "The theme's own colour. Now Playing always follows the album art." : 'One colour, always. Now Playing follows the album art.', accentCtl)}
      {#snippet motionCtl()}<Toggle label="Animations" checked={settings.motion} onchange={(v) => (settings.motion = v)} />{/snippet}
      {@render row('Animations', 'Smooth transitions and the rolling progress bar.', motionCtl)}
    </div>
  </section>

  <section>
    <h2>Playback</h2>
    <div class="panel">
      {#snippet autoplayCtl()}<Toggle label="Autoplay" checked={settings.autoplay} onchange={(v) => (settings.autoplay = v)} />{/snippet}
      {@render row('Autoplay', 'Keep going with similar songs when your music runs out.', autoplayCtl)}
      {#snippet adsCtl()}<Toggle label="Block ads" checked={settings.adBlocker} onchange={(v) => (v ? openDialog({ kind: 'ads' }) : (settings.adBlocker = false))} />{/snippet}
      {@render row('Block ads', settings.adBlocker ? "Straight to the music, at your own risk. YouTube's rules don't allow ad blockers." : "Off: YouTube's ads play unless you have Premium.", adsCtl)}
      {#snippet speedCtl()}<Choice label="Speed" value={settings.speed} options={SPEEDS} onpick={(v) => player.setSpeed(v)} />{/snippet}
      {@render row('Speed', '', speedCtl)}
      {#snippet sleepCtl()}
        <Choice label="Sleep timer" value={sleepValue} onpick={(v) => { sleepPick = v; now = Date.now(); player.setSleep(v); }}
          options={[{ value: null, label: 'Off' }, { value: 15, label: '15 min' }, { value: 30, label: '30 min' }, { value: 60, label: '1 hour' }, { value: 'track', label: 'End of song' }] as { value: number | 'track' | null; label: string }[]} />
      {/snippet}
      {@render row('Sleep timer', sleepNote, sleepCtl)}
    </div>
  </section>

  <section>
    <h2>Music videos</h2>
    <div class="panel">
      {#snippet preferCtl()}<Toggle label="Prefer music videos" checked={settings.preferVideo} onchange={(v) => (settings.preferVideo = v)} />{/snippet}
      {@render row('Prefer music videos', "Play a song's video whenever it has one. You can always switch in Now Playing.", preferCtl)}
      {#snippet qualityCtl()}<Choice label="Video quality" value={settings.videoQuality} options={QUALITY} onpick={(v) => (settings.videoQuality = v)} />{/snippet}
      {@render row('Highest video quality', 'Only used while a video is on screen.', qualityCtl)}
    </div>
  </section>

  <section>
    <h2>Lyrics</h2>
    <div class="panel">
      {#snippet sizeCtl()}
        <Choice label="Lyrics size" value={settings.lyricsSize} onpick={(v) => (settings.lyricsSize = v)}
          options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }]} />
      {/snippet}
      {@render row('Text size', '', sizeCtl)}
      {#snippet karaokeCtl()}<Toggle label="Word by word" checked={settings.lyricsKaraoke} onchange={(v) => (settings.lyricsKaraoke = v)} />{/snippet}
      {@render row('Word by word', 'Fill each line as it is sung, instead of lighting it up at once.', karaokeCtl)}
    </div>
  </section>

  <section>
    <h2>Windows</h2>
    <div class="panel">
      {#snippet trayCtl()}<Toggle label="Keep playing when closed" checked={settings.closeToTray} onchange={(v) => (settings.closeToTray = v)} />{/snippet}
      {@render row('Keep playing when closed', settings.closeToTray ? 'The close button hides Kaleido in the tray.' : 'The close button quits Kaleido.', trayCtl)}
      {#snippet startCtl()}<Toggle label="Start with Windows" checked={autostart} onchange={setAutostart} />{/snippet}
      {@render row('Start with Windows', 'Opens quietly in the tray when you sign in to this PC.', startCtl)}
    </div>
  </section>

  {#if discord.available}
    <section>
      <h2>Discord</h2>
      <div class="panel">
        {#snippet discordCtl()}<Toggle label="Show what I'm playing" checked={settings.discord} onchange={(v) => (settings.discord = v)} />{/snippet}
        {@render row("Show what I'm playing", settings.discord ? 'Your Discord status shows the song, artist and artwork while music plays.' : 'People on Discord can see the song, artist and artwork. Needs the Discord app on this PC.', discordCtl)}
      </div>
    </section>
  {/if}

  <section>
    <h2>Keyboard shortcuts</h2>
    <div class="panel keys">
      {#each KEYS as [k, what]}<div><kbd>{k}</kbd><span>{what}</span></div>{/each}
    </div>
  </section>

  <section>
    <h2>About</h2>
    <div class="panel">
      {#snippet rings()}<GutsRings />{/snippet}
      {#snippet updateCtl()}
        {#if updates.available}
          {@const newName = nameFromNotes(updates.available.notes)}
          <button class="btn btn-accent" disabled={updates.installing} onclick={installUpdate}>{updates.installing ? 'Updating…' : `Update to ${newName && newName !== RELEASE_NAME ? newName : updates.available.version}`}</button>
        {:else}
          <button class="btn btn-ghost" disabled={updates.checking} onclick={checkNow}>
            {#if updates.checking}<LoaderCircle size={16} class="spin" /> Checking…{:else}Check for updates{/if}
          </button>
        {/if}
      {/snippet}
      {@render row(`Kaleido: ${RELEASE_NAME}`, `Version ${version}. ${updates.error || updates.result || 'Checks for updates by itself while it runs.'}`, updateCtl, RELEASE_NAME === 'GUTS' ? rings : undefined)}
      {#snippet tourCtl()}<button class="btn btn-ghost" onclick={startTour}>Show me around</button>{/snippet}
      {@render row('Guide', 'A quick look at where everything is.', tourCtl)}
      {#snippet cssCtl()}<button class="btn btn-ghost" onclick={() => open('user-css')}>Edit user.css</button>{/snippet}
      {@render row('Custom styles', 'Go beyond the themes with your own CSS. Reload it from the tray menu.', cssCtl)}
      {#snippet communityCtl()}<button class="btn btn-ghost" onclick={() => open('discord')}>Join the Discord <ExternalLink size={15} /></button>{/snippet}
      {@render row('Community', 'Report a problem, ask for help or share an idea.', communityCtl)}
      {#snippet linksCtl()}
        <button class="btn btn-ghost" onclick={() => open('changelog')}>What's new</button>
        <button class="btn btn-ghost" onclick={() => open('github')}>GitHub</button>
      {/snippet}
      {@render row('Links', '', linksCtl)}
    </div>
    <p class="fine">Kaleido is an independent project and isn't made by or affiliated with YouTube or Google.</p>
  </section>
</div>

<style>
  .settings { max-width: 980px; padding-top: 4px; }
  h1 { font-size: clamp(34px, 6cqi, 60px); font-weight: 750; letter-spacing: -0.004em; margin-bottom: 26px; }
  section { margin-bottom: 36px; }
  h2 { font-size: 21px; font-weight: 750; margin-bottom: 12px; }
  .panel { border-radius: var(--r-lg); background: var(--surface); }
  .row { display: flex; align-items: center; gap: 12px 24px; padding: 16px 20px; min-height: 68px; }
  .row + .row { border-top: 1px solid var(--line); }
  .what { flex: 1 1 200px; min-width: 0; }
  .t { font-weight: 650; font-size: 15px; }
  .n { color: var(--text-2); font-size: 13px; line-height: 1.45; margin-top: 2px; overflow-wrap: anywhere; }
  .ctl { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 10px; }
  .ctl .btn { height: 38px; padding: 0 16px; font-size: 13.5px; }
  .btn:disabled { opacity: 0.55; pointer-events: none; }
  .danger { background: #d92d45; color: #fff; }
  .face { width: 48px; height: 48px; border-radius: 50%; flex: none; }
  .colour { width: 42px; height: 38px; padding: 0; border: 0; border-radius: var(--r-sm); background: none; cursor: pointer; }
  .colour::-webkit-color-swatch-wrapper { padding: 3px; }
  .colour::-webkit-color-swatch { border: 0; border-radius: calc(var(--r-sm) - 2px); box-shadow: 0 0 0 1px var(--line); }

  .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 18px 14px; margin-bottom: 20px; }
  .theme { display: flex; flex-direction: column; text-align: left; border-radius: var(--r-md); }
  .theme .t { margin-top: 10px; }
  .theme .n { margin-top: 1px; }
  .tile {
    position: relative;
    display: block;
    height: 104px;
    overflow: hidden;
    border-radius: var(--r-md);
    background: var(--p-bg);
    color: var(--p-text);
    box-shadow: inset 0 0 0 1px rgb(var(--tint) / 0.14);
    transition: transform 0.25s var(--ease);
  }
  .theme:hover .tile { transform: translateY(-3px); }
  [aria-checked='true'] .tile { outline: 3px solid var(--accent); outline-offset: 3px; }
  .aa { position: absolute; left: 14px; top: 10px; font-size: 34px; font-weight: 700; line-height: 1.1; letter-spacing: -0.004em; }
  .dots { position: absolute; left: 15px; bottom: 28px; display: flex; gap: 5px; }
  .dots i { width: 13px; height: 13px; border-radius: 50%; background: var(--p-1); }
  .dots i:nth-child(2) { background: var(--p-2); }
  .dots i:nth-child(3) { background: var(--p-3); }
  .barline { position: absolute; left: 15px; right: 15px; bottom: 14px; height: 4px; border-radius: 4px; background: color-mix(in srgb, var(--p-text) 20%, transparent); }
  .barline b { display: block; width: 58%; height: 100%; border-radius: 4px; background: var(--p-1); }
  .tick { position: absolute; right: 10px; top: 10px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: var(--accent); color: var(--accent-ink); }

  .keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px 28px; padding: 20px; }
  .keys div { display: flex; align-items: center; gap: 14px; }
  .keys span { color: var(--text-2); }
  kbd { flex: 0 0 112px; text-align: center; font: 600 12.5px var(--font-ui); padding: 5px 8px; border-radius: var(--r-sm); background: rgb(var(--tint) / 0.09); }
  .fine { color: var(--text-3); font-size: 12.5px; margin: 14px 4px 0; }

  @container page (max-width: 700px) {
    .row { flex-direction: column; align-items: stretch; }
    .what { flex: none; }
    .row:has(:global(.toggle)) { flex-direction: row; align-items: center; }
    .row:has(:global(.toggle)) .what { flex: 1 1 0; }
    .ctl { justify-content: flex-start; }
  }
</style>
