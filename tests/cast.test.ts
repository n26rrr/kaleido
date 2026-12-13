import { describe, expect, it } from 'vitest';
import { Remote } from '../src/lib/cast/remote';

/** A device that was asked for song A at 0 ms and is playing it, 200 s long. */
function playing(t = 0) {
  const r = new Remote();
  r.play('A', t, 0);
  r.hear('nowPlaying', { videoId: 'A', state: '3', currentTime: String(t), duration: '200' }, 500);
  r.hear('onStateChange', { state: '1', currentTime: String(t), duration: '200' }, 1000);
  return r;
}

describe('following a cast device', () => {
  it('keeps counting between messages, and stops on pause', () => {
    const r = playing(30);
    expect(r.report(6000)).toMatchObject({ videoId: 'A', t: 35, d: 200, playing: true, buffering: false });
    r.hear('onStateChange', { state: '2', currentTime: '36', duration: '200' }, 7000);
    expect(r.report(60000)).toMatchObject({ t: 36, playing: false });
  });

  it('waits where it was asked to start', () => {
    const r = new Remote();
    r.play('A', 42, 0);
    expect(r.report(3000)).toMatchObject({ t: 42, playing: true, buffering: true });
  });

  it('ignores what is left over from the previous song', () => {
    const r = playing();
    r.play('B', 0, 50000);
    expect(r.hear('onStateChange', { state: '0', currentTime: '200', duration: '200' }, 50300)).toBeNull();
    expect(r.hear('nowPlaying', { videoId: 'A', state: '1', currentTime: '50', duration: '200' }, 50400)).toBeNull();
    expect(r.report(50500)).toMatchObject({ videoId: 'B', t: 0, buffering: true });
    r.hear('nowPlaying', { videoId: 'B', state: '1', currentTime: '0', duration: '100' }, 51000);
    expect(r.report(52000)).toMatchObject({ videoId: 'B', t: 1, d: 100, buffering: false });
  });

  it('says once that a song is over, however the device puts it', () => {
    for (const [name, p] of [
      ['onStateChange', { state: '0', currentTime: '200', duration: '200' }],
      ['onStateChange', { state: '-1', currentTime: '0', duration: '0' }],
      ['nowPlaying', {}],
      ['nowPlaying', { videoId: 'Z', state: '3' }],
    ] as [string, Record<string, string>][]) {
      const r = playing(195);
      expect(r.hear(name, p, 6000)).toEqual({ videoId: 'A', ended: true });
      expect(r.hear(name, p, 6100)).toBeNull();
      expect(r.report(7000)).toBeNull();
      expect(r.finished).toBe(true);
    }
    // Or when it forgets to.
    const r = playing(195);
    expect(r.report(5000)).toMatchObject({ t: 199 });
    expect(r.report(13000)).toEqual({ videoId: 'A', ended: true });
  });

  it('does not take a hiccup in the middle for the end', () => {
    const r = playing(50);
    expect(r.hear('onStateChange', { state: '0', currentTime: '52', duration: '200' }, 3000)).toMatchObject({ playing: true, buffering: true });
    expect(r.hear('onStateChange', { state: '-1', currentTime: '0', duration: '200' }, 4000)).toMatchObject({ t: 52, playing: false });
  });

  it('notices someone else starting something, and a device that never plays', () => {
    expect(playing(50).hear('nowPlaying', { videoId: 'Z', state: '1' }, 3000)).toBe('taken');
    const r = new Remote();
    r.play('A', 0, 0);
    r.hear('onStateChange', { state: '-1' }, 8000);
    expect(r.report(20000)).toMatchObject({ buffering: true });
    expect(r.report(26000)).toBe('stuck');
  });

  it('accepts another version of the same song', () => {
    const r = new Remote();
    r.play('A', 0, 0);
    r.hear('nowPlaying', { videoId: 'A2', state: '1', currentTime: '4', duration: '200' }, 6000);
    expect(r.hear('nowPlaying', { videoId: 'A2', state: '1', currentTime: '6', duration: '200' }, 8000)).toMatchObject({ videoId: 'A', t: 6 });
  });

  it('shows ads, then goes back to the song', () => {
    const r = new Remote();
    r.play('A', 0, 0);
    expect(r.hear('onAdStateChange', { adState: '1', currentTime: '0', duration: '15' }, 1000)).toMatchObject({ ad: true, adD: 15 });
    expect(r.report(6000)).toMatchObject({ ad: true, adT: 5 });
    r.hear('onAdStateChange', { adState: '0' }, 16000);
    r.hear('nowPlaying', { videoId: 'A', state: '1', currentTime: '0', duration: '200' }, 16500);
    expect(r.report(17500)).toMatchObject({ t: 1, playing: true });
  });

  it('follows our own buttons without waiting for an answer', () => {
    const r = playing(50);
    r.pause(3000);
    expect(r.report(9000)).toMatchObject({ t: 52, playing: false });
    r.seek(120, 9000);
    r.resume(10000);
    expect(r.report(12000)).toMatchObject({ t: 122, playing: true });
  });
});
