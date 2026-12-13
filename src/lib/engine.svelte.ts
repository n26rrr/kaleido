// UI side of the engine bridge: request/reply over Tauri commands + events,
// plus reactive engine status (ready / signed in).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export interface EngineState {
  videoId: string;
  t?: number;
  d?: number;
  playing?: boolean;
  buffering?: boolean;
  volume?: number;
  ended?: boolean;
  /** An ad is playing before the track (no Premium). adT/adD: ad position/length. */
  ad?: boolean;
  adT?: number;
  adD?: number;
  /** YouTube refused to play this one; its reason. */
  error?: string;
  /** YouTube is offering its Skip button for this ad. */
  skippable?: boolean;
  /** Seconds until that button appears (YouTube's own countdown). */
  skipIn?: number;
  /** Ad number adN of adOf in this break. */
  adN?: number;
  adOf?: number;
  /** A message from the speaker or TV we're casting to: its name and what it says. */
  lounge?: [string, Record<string, string>];
}

interface Reply {
  id: number;
  ok: boolean;
  data: string;
}

/** consent: YouTube's cookie-choice page is open, waiting on the user. */
export const engine = $state({
  /** YouTube Music is loaded and answering. Briefly false again while signing in or out. */
  ready: false,
  /** It has been ready at least once, so the app itself is up. */
  started: false,
  loggedIn: false,
  consent: false,
});

let seq = 0;
const pending = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void; timer: number }>();
let readyWaiters: (() => void)[] = [];

listen<Reply>('engine://reply', ({ payload }) => {
  const p = pending.get(payload.id);
  if (!p) return;
  pending.delete(payload.id);
  clearTimeout(p.timer);
  const data = JSON.parse(payload.data);
  payload.ok ? p.res(data) : p.rej(new Error(String(data)));
});

let lastLoggedIn: boolean | null = null;
const readyListeners: (() => void)[] = [];
const awayListeners: (() => void)[] = [];
const loginListeners: ((loggedIn: boolean) => void)[] = [];

function setStatus(s: { ready: boolean; loggedIn: boolean }) {
  if (engine.ready && !s.ready) awayListeners.forEach((l) => l());
  engine.ready = s.ready;
  engine.loggedIn = s.loggedIn;
  if (s.ready) {
    engine.started = true;
    engine.consent = false;
    readyWaiters.forEach((w) => w());
    readyWaiters = [];
    readyListeners.forEach((l) => l());
    if (lastLoggedIn !== null && lastLoggedIn !== s.loggedIn) loginListeners.forEach((l) => l(s.loggedIn));
    lastLoggedIn = s.loggedIn;
  }
}

export const diag = (msg: string) => invoke('diag_log', { msg }).catch(() => {});

diag('ui loaded');
listen<{ ready: boolean; loggedIn: boolean }>('engine://ready', ({ payload }) => {
  diag(`engine://ready event ${JSON.stringify(payload)}`);
  setStatus(payload);
});
listen<boolean>('engine://consent', ({ payload }) => (engine.consent = payload));
// Don't rely on catching the one-off ready event: keep asking until ready.
let polls = 0;
async function pollStatus() {
  if (engine.ready) return;
  try {
    const s = await invoke<{ ready: boolean; loggedIn: boolean; consent: boolean }>('engine_status');
    if (polls++ === 0 || s.ready || s.consent !== engine.consent) diag(`engine_status ${JSON.stringify(s)}`);
    engine.consent = s.consent;
    if (s.ready && !engine.ready) setStatus(s);
  } catch (e) {
    diag(`engine_status failed: ${e}`);
  }
  if (!engine.ready) setTimeout(pollStatus, 1500);
}
pollStatus();

/** Connecting-screen actions. */
export const reloadEngine = () => invoke('engine_reload');
export const showEngineWindow = () => invoke('engine_show_window');

/** Called when the user signs in or out (engine reloaded in a new state). */
export function onLoginChange(fn: (loggedIn: boolean) => void) {
  loginListeners.push(fn);
}

/** Called when the engine page leaves YouTube Music (signing in or out, reloading). */
export const onEngineAway = (fn: () => void) => void awayListeners.push(fn);

/** Called every time the engine page has (re)loaded. */
export function onEngineReady(fn: () => void) {
  readyListeners.push(fn);
  if (engine.ready) fn();
}

function whenReady(): Promise<void> {
  return engine.ready ? Promise.resolve() : new Promise((r) => readyWaiters.push(r));
}

export async function call<T = unknown>(kind: string, payload: Record<string, unknown> = {}, timeoutMs = 20000): Promise<T> {
  await whenReady();
  const id = ++seq;
  return new Promise<T>((res, rej) => {
    const timer = window.setTimeout(() => {
      pending.delete(id);
      rej(new Error(`engine ${kind} timed out`));
    }, timeoutMs);
    pending.set(id, { res: res as (v: unknown) => void, rej, timer });
    invoke('engine_call', { id, kind, payload }).catch((e) => {
      pending.delete(id);
      clearTimeout(timer);
      rej(new Error(String(e)));
    });
  });
}

export const innertube = <T = unknown>(endpoint: string, body: Record<string, unknown> = {}) =>
  call<T>('it', { endpoint, body });

export function onEngineState(fn: (s: EngineState) => void) {
  return listen<EngineState>('engine://state', ({ payload }) => fn(payload));
}

export const signOut = () => invoke('engine_sign_out');
export const showLogin = () => invoke('engine_show_login');
/** Gets YouTube's own ad player ready for an EngineSlot, and puts it away again. */
export const showAd = () => invoke('engine_show_ad');
export const hideAd = () => invoke('engine_hide_ad');
