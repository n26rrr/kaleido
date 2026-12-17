// The last few searches, kept on this PC only.
const KEY = 'kaleido.searches';
const MAX = 8;

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

class Recent {
  list = $state.raw<string[]>(read());

  private set(list: string[]) {
    this.list = list;
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage is full: it still shows until Kaleido closes */
    }
  }

  add(q: string) {
    const query = q.trim();
    if (!query) return;
    this.set([query, ...this.list.filter((x) => x.toLowerCase() !== query.toLowerCase())].slice(0, MAX));
  }
  remove(q: string) {
    this.set(this.list.filter((x) => x !== q));
  }
  clear() {
    this.set([]);
  }
}

export const recent = new Recent();
