import { settings } from './settings.svelte';
import { ui } from './ui.svelte';

/** The step on screen, or -1. */
export const tour = $state({ step: -1 });

export function startTour() {
  ui.nowPlaying = ui.queue = false;
  tour.step = 0;
}
/** Finished or skipped: either way it doesn't come back by itself. */
export function endTour() {
  tour.step = -1;
  settings.tourDone = true;
}
