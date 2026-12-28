/** The icon is the thing itself: one dial from straight above, drawn by the code that draws it in the app. ?v= how far it is turned, ?fill= how much of the picture it takes. */
import { camera } from '../../src/view/camera';
import { Board, LAMP, PLATE, Scene } from '../../src/view/scene';

const Q = new URLSearchParams(location.search);
const num = (k: string, d: number) => +(Q.get(k) ?? d);
const b = new Board(1, 1, [{ count: 1, across: 1, down: 1 }], { w: 1, h: 1, lights: 1, rows: 1 });
b.plates[1 * PLATE - 1] = 1;
b.sheet.set([num('v', 0.62), 0]);
b.lights[0] = 1;
b.threads = 0;
b.lamps.set([0, 40, 0, 0.0001, 0, -1, 0, 0], 0 * LAMP);
const w = innerWidth;
const aim = { at: [0, 0, 0] as [number, number, number], dist: 20, el: 89.9, az: 0, fov: ((2 * 180) / Math.PI) * Math.atan(0.485 / num('fill', 0.9) / 20), shift: [0, 0] as [number, number] };
new Scene(document.getElementById('c') as HTMLCanvasElement).draw({ w, h: innerHeight, dpr: devicePixelRatio, camera: camera(aim, w, innerHeight), boards: [b], pad: [900, 900, 1], padOn: 0, shine: [], mirror: 0, bloom: num('bloom', 0.7), expose: num('expose', 1.45) });
Object.assign(window, { ready: true });
