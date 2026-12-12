import { invoke } from '@tauri-apps/api/core';
import { releaseLabel } from './release';

export interface UpdateInfo {
  version: string;
  current: string;
  notes?: string | null;
}

/** A newer release found on GitHub, and whether it is being installed. */
export const updates = $state<{ available: UpdateInfo | null; installing: boolean; error: string; checking: boolean; result: string }>({
  available: null,
  installing: false,
  error: '',
  checking: false,
  /** Outcome of the last check asked for in Settings. */
  result: '',
});

async function check() {
  if (updates.installing) return;
  try {
    updates.available = await invoke<UpdateInfo | null>('update_check');
  } catch {
    // Offline or GitHub unreachable: try again at the next interval.
  }
}

/** The "Check for updates" button. */
export async function checkNow() {
  if (updates.checking || updates.installing) return;
  updates.checking = true;
  updates.result = '';
  try {
    updates.available = await invoke<UpdateInfo | null>('update_check');
    updates.result = updates.available ? `${releaseLabel(updates.available.version, updates.available.notes)} is available` : "You're up to date";
  } catch {
    updates.result = "Couldn't reach GitHub. Try again later.";
  } finally {
    updates.checking = false;
  }
}

/** Checks shortly after launch, then every 6 hours while running. */
export function startUpdateChecks() {
  setTimeout(check, 15_000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

export async function installUpdate() {
  updates.installing = true;
  updates.error = '';
  try {
    await invoke('update_install'); // Kaleido closes and restarts on success.
  } catch (e) {
    updates.installing = false;
    updates.error = String(e);
  }
}
