export const toasts = $state<{ id: number; text: string; tag?: string }[]>([]);
let n = 0;

const timers = new Map<number, number>();

/** `tag`: a toast with the same tag takes the place of the last one, rather than piling up. */
export function toast(text: string, ms = 3200, tag?: string) {
  const old = tag ? toasts.find((t) => t.tag === tag) : undefined;
  if (old) {
    old.text = text;
    clearTimeout(timers.get(old.id));
    timers.set(old.id, window.setTimeout(() => drop(old.id), ms));
    return;
  }
  const id = ++n;
  toasts.push({ id, text, tag });
  timers.set(id, window.setTimeout(() => drop(id), ms));
}

function drop(id: number) {
  timers.delete(id);
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}

