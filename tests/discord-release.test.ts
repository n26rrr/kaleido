import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script
import { discordPost, send } from '../tools/discord-release.mjs';

const { version, codename } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const log = (lines: number) => `# Changelog\n\n## Encore · 1.2.3 (2026-01-01)\n\nHello.\n\n### New\n\n${Array.from({ length: lines }, (_, i) => `- **Thing ${i}.** It does something useful now.`).join('\n')}\n\n### Fixed\n\n- **Last one.**\n\n## Encore · 1.2.2 (2025-12-01)\n\n- Old news\n`;

describe('the Discord post for a release', () => {
  it('has this version, without the parts meant for GitHub', () => {
    const [e] = discordPost(version).embeds;
    expect(e.title).toBe(`${codename} (${version}) is out`);
    expect(e.url).toMatch(new RegExp(`/releases/tag/v${version}$`));
    expect(e.description).not.toContain('Get it');
    expect(e.description).toContain('Download Kaleido');
    expect(e.description.length).toBeLessThanOrEqual(4096);
  });

  it('can post an older version, and only that one', () => {
    const { description } = discordPost('1.2.3', { changelog: log(2) }).embeds[0];
    expect(description).toContain('Last one');
    expect(description).not.toContain('Old news');
    expect(() => discordPost('9.9.9', { changelog: log(2) })).toThrow('9.9.9');
  });

  it('cuts long notes between lines and links to the rest', () => {
    for (let n = 60; n < 100; n++) {
      const d: string = discordPost('1.2.3', { changelog: log(n) }).embeds[0].description;
      expect(d.length).toBeLessThanOrEqual(4096);
      if (!d.includes('full notes')) continue;
      expect(d.split("\n\nThere's more")[0]).toMatch(/useful now\.$/);
    }
  });

  describe('pings', () => {
    const role = '123456789012345678';
    const changelog = ['1.2.0', '1.2.3', '1.10.0', '1.2.10'].map((v) => `## Encore · ${v} (2026-01-01)\n\n- Hi\n`).join('\n');
    const ping = (v: string, o = {}) => { const p = discordPost(v, { changelog, ...o }); return [p.content, p.allowed_mentions]; };

    it('everyone for a big release', () => {
      for (const v of ['1.2.0', '1.10.0']) for (const o of [{}, { role }]) expect(ping(v, o)).toEqual(['@everyone', { parse: ['everyone'], roles: [] }]);
    });

    it('the updates role for a small one, or nobody', () => {
      for (const v of ['1.2.3', '1.2.10']) {
        expect(ping(v, { role })).toEqual([`<@&${role}>`, { parse: [], roles: [role] }]);
        expect(ping(v)).toEqual([undefined, { parse: [], roles: [] }]);
      }
    });

    it('nobody in a test', () => {
      for (const v of ['1.2.0', '1.2.3']) {
        const [content, allowed] = ping(v, { role, test: true });
        expect(content).toMatch(/test.+@everyone.+<@&/);
        expect(allowed).toEqual({ parse: [], roles: [] });
      }
    });
  });

  it('tries again when Discord is busy, and not after other errors', async () => {
    const answers = [429, 200, 400];
    const got: string[] = [];
    const server = createServer((q, r) => {
      let body = '';
      q.on('data', (c) => (body += c)).on('end', () => { got.push(`${q.url} ${JSON.parse(body).username}`); r.writeHead(answers.shift()!).end('{}'); });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const at = `http://127.0.0.1:${(server.address() as { port: number }).port}/hook`;
    await send(at, discordPost(version), { wait: 1 });
    expect(got).toEqual(['/hook?wait=true Kaleido', '/hook?wait=true Kaleido']);
    await expect(send(at, discordPost(version), { wait: 1 })).rejects.toThrow('400');
    expect(got).toHaveLength(3);
    server.close();
  });
});
