// Tells Rust what to show as your Discord status (see discord.rs), when that's switched on.
import { invoke } from '@tauri-apps/api/core';
import { sized } from './innertube/parse';
import { player } from './player/player.svelte';
import { settings } from './settings.svelte';

export const discord = $state({ available: false });
void invoke<boolean>('discord_available').then((on) => (discord.available = on)).catch(() => {});

/** The last thing sent: which song, and when it started by the clock. */
let sent = '';
let sentStart = 0;

function update() {
  const t = player.current;
  if (!discord.available || !settings.discord || !t || !player.playing) {
    if (sent) void invoke('discord_update', { presence: null }).catch(() => {});
    sent = '';
    return;
  }
  const length = (player.duration / player.speed) * 1000;
  // No bar during an ad or while loading: the song's own time isn't moving.
  const timed = !player.ad && !player.buffering && player.time > 0 && length > 0;
  const start = timed ? Math.round(Date.now() - (player.time / player.speed) * 1000) : 0;
  const key = [t.videoId, timed, Math.round(length / 1000)].join('|');
  // Already counting along by itself, unless someone jumped to another part.
  if (key === sent && Math.abs(start - sentStart) < 3000) return;
  sent = key;
  sentStart = start;
  void invoke('discord_update', {
    presence: {
      title: t.title,
      artist: t.artists.map((a) => a.name).join(', '),
      album: t.album?.name ?? '',
      thumb: t.thumb ? sized(t.thumb, 512) : '',
      start,
      end: timed ? Math.round(start + length) : 0,
    },
  }).catch(() => {});
}

$effect.root(() => {
  $effect(update);
});
