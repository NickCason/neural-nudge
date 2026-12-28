/**
 * Pull the lamps: take lamp after lamp out of the reader, as long as it still reads well enough. A lamp that is gone has
 * all its dials at zero. It stays dark, so no nudge ever reaches it again: nothing else has to be done to keep it out.
 */
import type { Net } from '../net/net';
import { DIALS, AT, FRONT } from '../story/table';

/** So many of 100 it has to read, or it is over. */
export const LEAST = 80;
/** What goes with a lamp: the dials below it, and one for it in each of the last ten plates. */
export const WITH = 785 + 10;

export class Pulled {
  readonly gone = new Uint8Array(FRONT);
  left = FRONT;

  get dials() {
    return DIALS[AT.deep] - (FRONT - this.left) * WITH;
  }
  /** Takes a lamp out. False if it is out already. */
  take(net: Net, j: number): boolean {
    if (j < 0 || j >= FRONT || this.gone[j]) return false;
    this.gone[j] = 1;
    this.left--;
    const [a, b] = net.layers;
    a.dials.fill(0, j * 785, (j + 1) * 785);
    for (let d = 0; d < 10; d++) b.dials[d * (FRONT + 1) + j] = 0;
    return true;
  }
  /** Any lamp that is still in. */
  any(r: () => number = Math.random): number {
    let k = Math.floor(r() * this.left);
    for (let j = 0; j < FRONT; j++) if (!this.gone[j] && k-- === 0) return j;
    return -1;
  }
}
