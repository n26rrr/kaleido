// Posts a version's notes to Discord. Used by .github/workflows/release.yml once the
// release is out. By hand: node tools/discord-release.mjs [version] [--preview] [--test]
// --test says it's a test and shows who gets pinged, without pinging them.
//
// Big releases (0.7.0) ping everyone, small ones (0.7.1) only the updates role.
//
//   DISCORD_WEBHOOK       the channel's webhook address. Anyone who has it can post
//                         there, so it's a repository secret and never printed.
//   DISCORD_UPDATES_ROLE  the updates role's id. Without it, small releases ping nobody.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { releaseNotes } from './release-notes.mjs';

const REPO = 'https://github.com/n26rrr/kaleido';
const ICON = 'https://raw.githubusercontent.com/n26rrr/kaleido/main/src-tauri/icons/icon.png';
/** The most Discord takes in one embed's text. */
const LIMIT = 4096;

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** Keeps whole lines, and doesn't end on a heading with nothing under it. */
function fit(text, room) {
  if (text.length <= room) return text;
  const lines = text.slice(0, room + 1).split('\n').slice(0, -1);
  while (lines.length && (!lines.at(-1).trim() || lines.at(-1).startsWith('#'))) lines.pop();
  return lines.join('\n');
}

export function discordPost(version, { changelog = read('CHANGELOG.md'), role, test = false } = {}) {
  const codename = changelog.match(/^## .+$/gm)?.map((h) => h.match(/^## (.+) · (\S+) \(/)).find((m) => m?.[2] === version)?.[1];
  if (!codename) throw new Error(`CHANGELOG.md has nothing for ${version}`);
  const url = `${REPO}/releases/tag/v${version}`;
  // The heading becomes the title, and "Get it" the line at the end.
  const notes = releaseNotes(changelog, { version, codename }).replace(/^## .+\n+/, '').split(/^### 💿 Get it/m)[0].trim();
  const get = `\n\n**[Download Kaleido](${url})**\nAlready have it? It updates itself, or check for updates in **Settings → About**.`;
  const more = `\n\nThere's more in the [full notes](${url}).`;
  const big = /^\d+\.\d+\.0$/.test(version);
  const small = role ? `<@&${role}>` : '';
  const content = test
    ? `🧪 Just a test, nothing new to download. Big releases will ping @everyone, small ones ${small || 'nobody yet'}.`
    : big ? '@everyone' : small;
  const whole = notes.length + get.length <= LIMIT;
  return {
    username: 'Kaleido',
    avatar_url: ICON,
    ...(content ? { content } : {}),
    // Nobody else gets pinged, whatever the notes say.
    allowed_mentions: { parse: big && !test ? ['everyone'] : [], roles: !big && role && !test ? [role] : [] },
    embeds: [{
      title: `${codename} (${version}) is out`,
      url,
      color: 0xb9a7ff,
      description: whole ? notes + get : fit(notes, LIMIT - more.length - get.length) + more + get,
      thumbnail: { url: ICON },
    }],
  };
}

export async function send(webhook, post, { tries = 3, wait = 2000 } = {}) {
  const to = new URL(webhook);
  to.searchParams.set('wait', 'true'); // answer once it's really posted
  for (let n = 1; ; n++) {
    const r = await fetch(to, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(post) });
    if (r.ok) return;
    // Only when Discord says it was too busy: after anything else it may have been posted.
    if (r.status !== 429 || n >= tries) throw new Error(`Discord answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
    await new Promise((done) => setTimeout(done, Number(r.headers.get('retry-after')) * 1000 || wait));
  }
}

async function main(args) {
  const version = (args.find((a) => !a.startsWith('--')) ?? JSON.parse(read('package.json')).version).replace(/^v/, '');
  let role = process.env.DISCORD_UPDATES_ROLE?.trim();
  if (role && !/^\d{15,25}$/.test(role)) {
    console.warn('DISCORD_UPDATES_ROLE should be the role id, just the long number. Posting without it.');
    role = undefined;
  }
  const post = discordPost(version, { role, test: args.includes('--test') });
  if (args.includes('--preview')) return console.log(JSON.stringify(post, null, 2));
  const webhook = process.env.DISCORD_WEBHOOK?.trim();
  if (!webhook) return console.log('No DISCORD_WEBHOOK set, so nothing was posted.');
  if (!/^https:\/\/(\w+\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(webhook)) throw new Error('DISCORD_WEBHOOK is not a Discord webhook address');
  await send(webhook, post);
  console.log(`Posted ${version} to Discord.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
