// Google Cast: playing on a speaker or TV. Rust finds the devices and opens YouTube
// Music on one (cast.rs); the engine page is its remote (the lounge in engine.js).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { call, onEngineAway, onEngineState, type EngineState } from '../engine.svelte';
import { Remote, type Outcome } from './remote';

export interface CastDevice {
  id: string;
  name: string;
  model: string;
  /** Has a screen. */
  video: boolean;
  /** Several speakers playing together. */
  group: boolean;
}

export const cast = $state<{ on: CastDevice | null; connecting: CastDevice | null; devices: CastDevice[]; looking: boolean; menu: { x: number; y: number } | null }>({
  on: null,
  connecting: null,
  devices: [],
  looking: false,
  menu: null,
});

const remote = new Remote();
let last = '';
let told: { state: (s: EngineState) => void; lost: (why: 'gone' | 'stuck' | 'taken', d: CastDevice) => void; volume: (v: number) => void };
/** The player's ears: what the device does, that it's gone, and its volume. */
export const onCast = (l: typeof told) => void (told = l);

/** Looks for devices once more; ones already found stay listed meanwhile. */
export async function lookAround() {
  if (cast.looking) return;
  cast.looking = true;
  try {
    const found = await invoke<CastDevice[]>('cast_devices');
    cast.devices = cast.on && !found.some((d) => d.id === cast.on!.id) ? [cast.on, ...found] : found;
  } catch {
    /* none then */
  } finally {
    cast.looking = false;
  }
}

/** Opens YouTube Music on a device. Returns its volume. */
export async function connect(d: CastDevice): Promise<number> {
  cast.connecting = d;
  try {
    const s = await invoke<{ screenId: string; volume: number }>('cast_connect', { id: d.id }).catch((e) => Promise.reject(new Error(String(e))));
    try {
      await call('loungeOpen', { screenId: s.screenId });
    } catch (e) {
      void invoke('cast_stop', { music: true });
      throw e;
    }
    cast.on = d;
    return s.volume;
  } finally {
    cast.connecting = null;
  }
}

export async function disconnect() {
  cast.on = null;
  await call('loungeClose').catch(() => {});
  await invoke('cast_stop', { music: true }).catch(() => {});
}

function lose(why: 'gone' | 'stuck' | 'taken') {
  const d = cast.on;
  if (!d) return;
  cast.on = null;
  void call('loungeClose').catch(() => {});
  void invoke('cast_stop', { music: why !== 'taken' }).catch(() => {});
  told.lost(why, d);
}

function tell(o: Outcome) {
  if (!o) return;
  if (typeof o === 'string') lose(o);
  else told.state(o);
}

/** The same orders the engine takes, for the device instead. */
export async function castCall(kind: 'play' | 'pause' | 'resume' | 'seek', { videoId = '', t = 0 }: { videoId?: string; t?: number } = {}) {
  const now = performance.now();
  const say = (name: string, params: Record<string, unknown> = {}) => call('loungeSend', { name, params });
  // After the last song, Play and the progress bar start it once more.
  if (remote.finished && kind !== 'play') {
    if (kind === 'pause' || !last) return;
    return castCall('play', { videoId: last, t });
  }
  if (kind === 'play') {
    last = videoId;
    remote.play(videoId, t, now);
    await say('setPlaylist', { videoId, videoIds: videoId, currentIndex: 0, currentTime: Math.floor(t) });
  } else if (kind === 'seek') {
    remote.seek(t, now);
    await say('seekTo', { newTime: Math.floor(t) });
  } else {
    remote[kind](now);
    await say(kind === 'resume' ? 'play' : 'pause');
  }
}

let wanted = 0;
let volumeTimer = 0;
let volumeAt = 0;
/** Dragging the slider gives dozens of these; the device gets a few. */
export function castVolume(v: number) {
  wanted = v;
  volumeAt = performance.now();
  volumeTimer ||= window.setTimeout(() => {
    volumeTimer = 0;
    void invoke('cast_volume', { v: wanted }).catch(() => {});
  }, 120);
}

void onEngineState((s) => {
  if (!s.lounge || !cast.on) return;
  const [name, params] = s.lounge;
  if (name === 'closed') lose('gone');
  else tell(remote.hear(name, params, performance.now()));
});
void listen('cast://gone', () => lose('gone'));
void listen<number>('cast://volume', ({ payload }) => {
  // Its answers to a drag arrive late, and would pull the slider back.
  if (cast.on && performance.now() - volumeAt > 1500) told.volume(payload);
});
// Signing in or out reloads the page the remote lives in.
onEngineAway(() => lose('gone'));
setInterval(() => {
  if (cast.on) tell(remote.report(performance.now()));
}, 500);
