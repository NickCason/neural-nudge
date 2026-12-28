/** Gives one lesson after the other, away from the page, so that the page stays smooth while thousands of them go by. */
import { ACROSS, LEARN, LETTERS, TEST } from '../data/sheet';
import { Book, lesson, type Kind } from './lesson';
import { Net } from './net';
import { Pictures } from './pictures';

export type Order =
  | { do: 'fetch'; url: string }
  | { do: 'pictures'; from: Uint32Array; which: Uint16Array; bright: Float32Array }
  | { do: 'book'; letters: Uint8Array }
  | { do: 'teach'; job: number; kind: Kind; sizes: number[]; dials: Float32Array[]; n: number; rate: number; top: number }
  | { do: 'stop' }
  | { do: 'back'; dials: Float32Array[] };
export interface News {
  job: number;
  n: number;
  rate: number;
  dials: Float32Array[];
  done: boolean;
}
/** The handwriting, unpacked; null if this browser cannot do that here. */
export interface Unpacked {
  pictures: { from: Uint32Array; which: Uint16Array; bright: Float32Array } | null;
}

let pictures: Pictures | null = null;
let book: Book | null = null;
let net: Net | null = null;
let job = 0;
let kind: Kind = 'deep';
let n = 0;
let rate = 0;
let top = 0;
let owed = 0;
let was = 0;
let told = 0;
let going = false;
let spare: Float32Array[] | null = null;

function tell(done: boolean) {
  const dials = net!.layers.map((l, i) => {
    const to = spare?.[i]?.length === l.dials.length ? spare[i] : new Float32Array(l.dials.length);
    to.set(l.dials);
    return to;
  });
  spare = null;
  (self as unknown as Worker).postMessage({ job, n, rate, dials, done } satisfies News, dials.map((d) => d.buffer as ArrayBuffer));
}
function run() {
  if (!going) return;
  const now = performance.now();
  const dt = Math.min(0.1, (now - was) / 1000);
  was = now;
  rate = Math.min(top, rate * Math.exp(dt * 1.7));
  owed = Math.min(owed + dt * rate, rate * 0.1 + 1);
  while (owed >= 1 && performance.now() - now < 22) {
    lesson(kind, net!, n++, { pictures, book });
    owed--;
  }
  if (now - told > 40) {
    told = now;
    tell(false);
  }
  setTimeout(run, owed >= 1 ? 0 : 4);
}
/** Unpacks the sheet of handwriting here: on the page it would stand still for a third of a second. */
async function unpack(url: string) {
  let answer: Unpacked = { pictures: null };
  try {
    const b = await createImageBitmap(await (await fetch(url)).blob());
    const c = new OffscreenCanvas(b.width, b.height);
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(b, 0, 0);
    pictures = Pictures.cut(x.getImageData(0, 0, b.width, b.height).data, b.width, LEARN + TEST + LETTERS, ACROSS);
    // some browsers hand over an empty picture without a word
    if (pictures.which.length > 200_000) answer = { pictures: { from: pictures.from.slice(), which: pictures.which.slice(), bright: pictures.bright.slice() } };
  } catch {
    // then the page does it itself
  }
  const p = answer.pictures;
  (self as unknown as Worker).postMessage(answer, p ? [p.from.buffer, p.which.buffer, p.bright.buffer] : []);
}
self.onmessage = (e: MessageEvent<Order>) => {
  const m = e.data;
  if (m.do === 'fetch') void unpack(m.url);
  if (m.do === 'pictures') pictures = new Pictures(m.from, m.which, m.bright);
  if (m.do === 'book') book = new Book(m.letters);
  if (m.do === 'back') spare = m.dials;
  if (m.do === 'teach') {
    ({ job, kind, n, rate, top } = m);
    net = new Net(m.sizes);
    net.layers.forEach((l, i) => l.dials.set(m.dials[i]));
    owed = 0;
    was = told = performance.now();
    if (!going) {
      going = true;
      run();
    }
  }
  if (m.do === 'stop' && going) {
    going = false;
    tell(true);
  }
};
