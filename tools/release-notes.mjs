// Prints the notes for the GitHub release: this version's part of CHANGELOG.md, and
// how to install it. Used by .github/workflows/release.yml.
//
// The heading must stay the album name alone: installed copies read it from there
// and add the number themselves (see src/lib/release.ts).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

export function releaseNotes(changelog = read('CHANGELOG.md'), { version, codename } = JSON.parse(read('package.json'))) {
  const part = changelog.split(/^## /m).find((s) => s.startsWith(`${codename} · ${version} (`));
  if (!part) throw new Error(`CHANGELOG.md has no "## ${codename} · ${version} (date)"`);
  const body = part.slice(part.indexOf('\n')).trim();
  return `## ${codename}

${body}

### 💿 Get it

- **New here?** Download **Kaleido_${version}_x64-setup.exe** below and run it.
- **Already have Kaleido?** Sit tight, it updates itself. In a hurry? Check for updates in Settings.
- **Questions or ideas?** Come and say hi on [Discord](https://discord.gg/Tx5MtV7urE).
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(releaseNotes());
