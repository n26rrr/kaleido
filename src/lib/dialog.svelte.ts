// The one dialog that can be open: picking a playlist for a song, naming a new one, or
// making sure before deleting one or blocking ads, or YouTube's player for skipping an ad.
import { showAd } from './engine.svelte';
import type { Track } from './innertube/models';

export type DialogKind =
  | { kind: 'add'; track: Track }
  | { kind: 'create'; track?: Track }
  | { kind: 'delete'; id: string; title: string }
  | { kind: 'ads' }
  | { kind: 'skip' };

export const dialog = $state<{ open: DialogKind | null }>({ open: null });

export function openDialog(d: DialogKind) {
  dialog.open = d;
}
/** YouTube's ad player, where the user can press its Skip button. */
export async function openSkip() {
  await showAd();
  openDialog({ kind: 'skip' });
}
export function closeDialog() {
  dialog.open = null;
}
