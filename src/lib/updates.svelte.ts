import { invoke } from '@tauri-apps/api/core';

export interface UpdateInfo {
  version: string;
  current: string;
  notes?: string | null;
}

/** A newer release found on GitHub, and whether it is being installed. */
export const updates = $state<{ available: UpdateInfo | null; installing: boolean; error: string }>({
  available: null,
  installing: false,
  error: '',
});

async function check() {
  if (updates.installing) return;
  try {
    updates.available = await invoke<UpdateInfo | null>('update_check');
  } catch {
    // Offline or GitHub unreachable: try again at the next interval.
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
