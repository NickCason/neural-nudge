/** The page's side of the teacher. */
import type { Kind } from './lesson';
import type { Net } from './net';
import type { News, Order } from './teacher';

export class School {
  private w: Worker | null = null;
  private job = 0;
  private net: Net | null = null;
  /** Who is being taught. */
  kind: Kind = 'deep';
  /** Lessons are going on, or the last ones are still on their way. */
  open = false;
  n = 0;
  rate = 0;
  onnews: () => void = () => {};

  /** `call` brings the worker with teacher.ts in it. */
  constructor(call: () => Worker) {
    try {
      this.w = call();
      this.w.onmessage = (e: MessageEvent<News>) => this.news(e.data);
      this.w.onerror = () => {
        this.w = null;
        this.open = false;
      };
    } catch {
      this.w = null;
    }
  }
  get there() {
    return !!this.w;
  }
  send(m: Order, move: Transferable[] = []) {
    this.w?.postMessage(m, move);
  }
  teach(kind: Kind, net: Net, n: number, rate: number, top: number) {
    this.net = net;
    this.kind = kind;
    this.n = n;
    this.rate = rate;
    this.open = true;
    this.send({ do: 'teach', job: ++this.job, kind, sizes: net.sizes, dials: net.layers.map((l) => l.dials), n, rate, top });
  }
  stop() {
    if (this.open) this.send({ do: 'stop' });
  }
  /** Whatever is still on its way does not count any more. */
  drop() {
    this.stop();
    this.job++;
    this.open = false;
  }
  private news(m: News) {
    if (m.job !== this.job || !this.net) return;
    const old = this.net.layers.map((l, i) => {
      const o = l.dials;
      l.dials = m.dials[i];
      return o;
    });
    this.send({ do: 'back', dials: old }, old.map((d) => d.buffer as ArrayBuffer));
    this.n = m.n;
    this.rate = m.rate;
    if (m.done) this.open = false;
    this.onnews();
  }
}
