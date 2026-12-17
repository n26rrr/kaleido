import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseMoods, parseSuggestions } from '../src/lib/innertube/parse';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

describe('search suggestions', () => {
  const s = parseSuggestions(fixture('suggest.json'));
  it('splits each search into what was typed and the rest', () => {
    expect(s.queries[0]).toEqual({ query: 'olivia rodrigo', typed: 'olivia ro', rest: 'drigo' });
    expect(s.queries).toHaveLength(6);
  });
  it('has the artist, songs and playlists that fit', () => {
    expect(s.items.map((c) => c.kind)).toEqual(['artist', 'song', 'playlist', 'song', 'song']);
    expect(s.items[0]).toMatchObject({ title: 'Olivia Rodrigo', browseId: expect.any(String) });
    expect(s.items[1].track?.videoId).toBeTruthy();
    expect(s.items[1].subtitle).toBe('Song • Olivia Rodrigo');
  });
  it('copes with nothing', () => {
    expect(parseSuggestions({})).toEqual({ queries: [], items: [] });
  });
});

describe('moods and genres', () => {
  const groups = parseMoods(fixture('moods.json'));
  it('reads both groups, with a colour and a way in for each tile', () => {
    expect(groups.map((g) => g.title)).toEqual(['Moods and moments', 'Genres']);
    expect(groups[0].moods[0]).toEqual({ title: 'Chill', color: expect.stringMatching(/^#[0-9a-f]{6}$/), params: expect.any(String) });
  });
});
