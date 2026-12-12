import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script
import { releaseNotes } from '../tools/release-notes.mjs';
import { nameFromNotes, releaseLabel } from '../src/lib/release';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describe('release names', () => {
  it('reads the name from the release notes', () => {
    expect(nameFromNotes('## Encore\n\nDownload **Kaleido**')).toBe('Encore');
    expect(releaseLabel('0.6.0', '## Encore\r\n\r\nDownload')).toBe('Encore (0.6.0)');
  });

  it('falls back to the number', () => {
    for (const notes of [undefined, null, '', 'Download it.\n\n## Encore']) expect(releaseLabel('0.6.0', notes)).toBe('0.6.0');
  });

  it('puts this version of the changelog in the release notes, and only this one', () => {
    const { version, codename } = JSON.parse(read('package.json'));
    const notes: string = releaseNotes();
    expect(releaseLabel(version, notes)).toBe(`${codename} (${version})`);
    expect(notes).toMatch(/^### .+\n\n- \*\*/m);
    expect(notes.match(/^## /gm)).toHaveLength(1);
  });

  // Stops a release going out with last time's name or number.
  it('has the same name and number everywhere', () => {
    const { version, codename } = JSON.parse(read('package.json'));
    expect(read('CHANGELOG.md').match(/^## .+$/m)?.[0]).toContain(`## ${codename} · ${version} (`);
    expect(JSON.parse(read('src-tauri/tauri.conf.json')).version).toBe(version);
    expect(read('src-tauri/Cargo.toml')).toContain(`\nversion = "${version}"`);
  });
});
