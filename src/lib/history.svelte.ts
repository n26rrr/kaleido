// What you've listened to in Kaleido, kept on this PC only.
import { addHeard, readHeard, type Heard } from './heard';
import { onHeard } from './player/player.svelte';

const KEY = 'kaleido.history';

class History {
  list = $state.raw<Heard[]>(readHeard(localStorage.getItem(KEY)));

  constructor() {
    onHeard((t) => this.set(addHeard(this.list, $state.snapshot(t), Date.now())));
  }

  private set(list: Heard[]) {
    this.list = list;
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage is full: it still shows until Kaleido closes */
    }
  }

  remove(h: Heard) {
    this.set(this.list.filter((x) => x !== h));
  }
  clear() {
    this.set([]);
  }
}

export const history = new History();
