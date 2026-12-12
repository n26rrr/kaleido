import { describe, expect, it } from 'vitest';
import { splitLyric, wordFill } from '../src/lib/lyrics';

const words = (ws: { text: string }[]) => ws.map((w) => w.text).join(' ');

describe('splitLyric', () => {
  it('keeps a plain line as main words', () => {
    const p = splitLyric("Is this the real life?");
    expect(words(p.main)).toBe('Is this the real life?');
    expect(p.bg).toEqual([]);
    expect(p.total).toBe('Isthisthereallife?'.length);
  });

  it('moves bracketed backing vocals to their own line', () => {
    const p = splitLyric("I'm never gonna dance again (never, never)");
    expect(words(p.main)).toBe("I'm never gonna dance again");
    expect(words(p.bg)).toBe('never, never');
  });

  it('keeps singing order across main and bracketed words', () => {
    const p = splitLyric('Hello (echo) world');
    const [hello, world] = p.main;
    const [echo] = p.bg;
    expect(hello.start).toBe(0);
    expect(echo.start).toBe(5);
    expect(world.start).toBe(9);
  });

  it('handles a line that is entirely in brackets', () => {
    const p = splitLyric('(Ooh, ooh)');
    expect(p.main).toEqual([]);
    expect(words(p.bg)).toBe('Ooh, ooh');
  });

  it('attaches stray punctuation after a bracket to the previous word', () => {
    const p = splitLyric('Stay (stay), please');
    expect(words(p.main)).toBe('Stay please');
    expect(words(p.bg)).toBe('stay,');
  });

  it('supports square brackets and unbalanced brackets', () => {
    expect(words(splitLyric('[Chorus] Here we go').bg)).toBe('Chorus');
    expect(words(splitLyric('Go (go go').bg)).toBe('go go');
  });
});

describe('wordFill', () => {
  it('sweeps word by word', () => {
    const p = splitLyric('aaaa bbbb');
    const [a, b] = p.main;
    expect(wordFill(a, 0.25, p.total)).toBe(0.5);
    expect(wordFill(b, 0.25, p.total)).toBe(0);
    expect(wordFill(a, 0.75, p.total)).toBe(1);
    expect(wordFill(b, 0.75, p.total)).toBe(0.5);
  });
});
