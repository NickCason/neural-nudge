/** The page's side of the teacher. */
import { ACROSS, LEARN, LETTERS, TEST } from '../data/sheet';
import type { Kind } from './lesson';
import type { Net } from './net';
import { Pictures } from './pictures';
import type { News, Order, Unpacked } from './teacher';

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
      this.w.onmessage = (e: MessageEvent<News | Unpacked>) => ('pictures' in e.data ? this.unpacked(e.data) : this.news(e.data));
      this.w.onerror = () => {
        this.w = null;
        this.open = false;
        this.unpacked({ pictures: null });
      };
    } catch {
      this.w = null;
    }
  }
  get there() {
    return !!this.w;
  }
  private unpacked: (u: Unpacked) => void = () => {};
  /** The handwriting. The teacher unpacks it, because that takes a while; if that is not possible, it is done here. */
  async pictures(url: string): Promise<Pictures> {
    if (this.w) {
      const { pictures } = await new Promise<Unpacked>((r) => {
        this.unpacked = r;
        this.send({ do: 'fetch', url: new URL(url, document.baseURI).href });
      });
      if (pictures) return new Pictures(pictures.from, pictures.which, pictures.bright);
    }
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [img.width, img.height];
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0);
    const p = Pictures.cut(x.getImageData(0, 0, c.width, c.height).data, c.width, LEARN + TEST + LETTERS, ACROSS);
    c.width = c.height = 0; // 32 MB that a phone wants back
    this.send({ do: 'pictures', from: p.from, which: p.which, bright: p.bright });
    return p;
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
  /** Sends the teacher home. */
  close() {
    this.drop();
    this.w?.terminate();
    this.w = null;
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
