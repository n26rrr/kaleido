// The app's current colours: from the playing song, the theme, or the user's pick.
import { sized } from '../innertube/parse';
import { player } from '../player/player.svelte';
import { settings } from '../settings.svelte';
import { applyAccent, extractPalette, paletteFromHex, type Palette } from './palette';
import { themeById } from './themes';

export const look = $state<{ palette: Palette }>({ palette: themeById(settings.theme).palette });

const root = document.documentElement;
function applyTheme() {
  const t = themeById(settings.theme);
  root.dataset.theme = t.id;
  root.dataset.scheme = t.light ? 'light' : 'dark';
  root.dataset.motion = settings.motion ? 'on' : 'off';
}
applyTheme(); // before the first paint

$effect.root(() => {
  $effect(applyTheme);
  $effect(() => {
    const theme = themeById(settings.theme).palette;
    const thumb = player.current?.thumb;
    if (settings.accent === 'custom') look.palette = paletteFromHex(settings.customAccent);
    else if (settings.accent === 'theme' || !thumb) look.palette = theme;
    else {
      let stale = false;
      void extractPalette(sized(thumb, 200)).then((p) => {
        if (!stale) look.palette = p;
      });
      return () => (stale = true);
    }
  });
  $effect(() => applyAccent(look.palette));
});

export function pickTheme(id: string) {
  settings.theme = id;
  if (settings.accent !== 'custom') settings.accent = themeById(id).accent;
}
