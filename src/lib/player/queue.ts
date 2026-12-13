// Pure queue navigation. The player keeps `order`, a list of queue indexes
// (identity when not shuffled), and a position `pos` within it.

export type Repeat = 'off' | 'all' | 'one';

/** Identity order, or a shuffle that keeps `current` first so playback doesn't jump. */
export function makeOrder(len: number, shuffle: boolean, current = 0, rand = Math.random): number[] {
  const order = Array.from({ length: len }, (_, i) => i);
  if (!shuffle || len < 2) return order;
  const rest = order.filter((i) => i !== current);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [current, ...rest];
}

/** Position after `pos` when a track ends or Next is pressed; null = stop. */
export function nextPos(pos: number, len: number, repeat: Repeat, manual: boolean): number | null {
  if (len === 0) return null;
  if (repeat === 'one' && !manual) return pos;
  if (pos + 1 < len) return pos + 1;
  return repeat === 'off' ? null : 0;
}

/** Position for Previous: restart the track if more than 3 s in, else go back. */
export function prevPos(pos: number, len: number, repeat: Repeat, elapsed: number): number | 'restart' {
  if (elapsed > 3 || len === 0) return 'restart';
  if (pos > 0) return pos - 1;
  return repeat === 'all' ? len - 1 : 'restart';
}

/** Append items to an order, keeping already-played positions stable. */
export function extendOrder(order: number[], oldLen: number, newLen: number, shuffle: boolean, pos: number, rand = Math.random): number[] {
  const added = Array.from({ length: newLen - oldLen }, (_, i) => oldLen + i);
  if (!shuffle) return [...order, ...added];
  const upcoming = [...order.slice(pos + 1), ...added];
  for (let i = upcoming.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
  }
  return [...order.slice(0, pos + 1), ...upcoming];
}

/** The order with the song at place `from` moved to place `to`. */
export function moveItem(order: number[], from: number, to: number): number[] {
  const out = [...order];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

/** The order once the track at `index` has been taken out of the queue. */
export const dropIndex = (order: number[], index: number) => order.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i));
