// The app's current colours: the theme's accent, the album art's, or the user's pick.
import { sized } from '../innertube/parse';
import { player } from '../player/player.svelte';
import { settings } from '../settings.svelte';
import { installShapes } from '../shapes';
import { applyAccent, extractPalette, paletteFromHex, type Palette } from './palette';
import { themeById } from './themes';

const first = themeById(settings.theme).palette;
export const look = $state<{ /** Taken from the playing song's artwork: always used in Now Playing. */ art: Palette }>({ art: first });

const root = document.documentElement;
function applyTheme() {
  const t = themeById(settings.theme);
  root.dataset.theme = t.id;
  root.dataset.scheme = t.light ? 'light' : 'dark';
  root.dataset.motion = settings.motion ? 'on' : 'off';
  installShapes(t.id === 'terminal');
}
applyTheme(); // before the first paint

$effect.root(() => {
  $effect(applyTheme);
  $effect(() => {
    const thumb = player.current?.thumb;
    if (!thumb) {
      look.art = themeById(settings.theme).palette;
      return;
    }
    let stale = false;
    void extractPalette(sized(thumb, 200)).then((p) => {
      if (!stale) look.art = p;
    });
    return () => (stale = true);
  });
  $effect(() => {
    applyAccent(settings.accent === 'custom' ? paletteFromHex(settings.customAccent) : settings.accent === 'music' ? look.art : themeById(settings.theme).palette);
  });
});
