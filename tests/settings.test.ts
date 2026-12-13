import { describe, expect, it } from 'vitest';
import { DEFAULTS, mergeSettings } from '../src/lib/settings.svelte';

describe('saved settings', () => {
  it('starts new people on the defaults', () => {
    expect(mergeSettings({})).toEqual(DEFAULTS);
    expect(DEFAULTS).toMatchObject({ theme: 'kaleido', accent: 'theme', sidebarCollapsed: true, tourDone: false });
  });
  it('shows lyrics in the mini player until they are switched off', () => {
    expect(mergeSettings({ speed: 1 }).miniLyrics).toBe(true);
    expect(mergeSettings({ miniLyrics: false }).miniLyrics).toBe(false);
  });
  it('never blocks ads unless someone switched that on', () => {
    expect(DEFAULTS.adBlocker).toBe(false);
    expect(mergeSettings({ speed: 1 }).adBlocker).toBe(false);
    expect(mergeSettings({ ...DEFAULTS, adBlocker: true }).adBlocker).toBe(true);
  });
  it('moves older settings to the new look once, and keeps the rest', () => {
    const old = { theme: 'midnight', accent: 'music', sidebarCollapsed: false, speed: 1.25, tourDone: true };
    expect(mergeSettings(old)).toMatchObject({ theme: 'kaleido', accent: 'theme', sidebarCollapsed: true, speed: 1.25 });
    expect(mergeSettings({ ...old, theme: 'aurora', accent: 'custom' })).toMatchObject({ theme: 'aurora', accent: 'custom' });
  });
  it('leaves choices made after that alone', () => {
    const mine = { ...mergeSettings({ theme: 'kaleido' }), accent: 'music', sidebarCollapsed: false };
    expect(mergeSettings(JSON.parse(JSON.stringify(mine)))).toMatchObject({ accent: 'music', sidebarCollapsed: false });
  });
});
