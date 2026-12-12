export const toasts = $state<{ id: number; text: string }[]>([]);
let n = 0;

export function toast(text: string, ms = 3200) {
  const id = ++n;
  toasts.push({ id, text });
  setTimeout(() => {
    const i = toasts.findIndex((t) => t.id === id);
    if (i >= 0) toasts.splice(i, 1);
  }, ms);
}
