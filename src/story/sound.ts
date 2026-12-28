/**
 * What one hears. Nothing is a recording; every sound is made of the same thing as the picture: how far something turns,
 * how wrong a lamp still is. A lens ring clicks as it turns. Lamp and ring have a tone each, and when they are equally
 * bright the beating between the two stops. A nudge is a click for every dial that turns, thousands of them are rain, and
 * the rain gets thinner as fewer lamps are wrong.
 */
export type Heard = 'tick' | 'tune' | 'match' | 'turned' | 'rain' | 'letter' | 'pen' | 'wind' | 'sea' | 'dot' | 'pulled' | 'fell' | 'right' | 'wrong';

/** Drops a second, and how loud each may be: many nudges, few of them, and the plain. */
const RAIN = { pour: [2600, 0.1], drip: [70, 0.42], sea: [900, 0.14] };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class Ears {
  private out: GainNode;
  private noise: AudioBuffer;
  private loops = new Map<string, { gain: GainNode; tone?: BiquadFilterNode; src: AudioBufferSourceNode }>();
  private tones: { a: OscillatorNode; b: OscillatorNode; ga: GainNode; gb: GainNode } | null = null;
  private last = 0;
  private letters = 0;

  constructor(private c: BaseAudioContext, to: AudioNode = c.destination) {
    const press = c.createDynamicsCompressor();
    press.threshold.value = -16;
    press.ratio.value = 5;
    press.attack.value = 0.004;
    press.release.value = 0.16;
    this.out = c.createGain();
    this.out.gain.value = 1.5;
    this.out.connect(press).connect(to);
    this.noise = this.buffer(2, (d) => {
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    });
  }
  mute(yes: boolean) {
    this.out.gain.setTargetAtTime(yes ? 0 : 1.5, this.c.currentTime, 0.04);
  }
  private buffer(seconds: number, fill: (d: Float32Array, rate: number) => void, channels = 1) {
    const b = this.c.createBuffer(channels, Math.round(seconds * this.c.sampleRate), this.c.sampleRate);
    for (let k = 0; k < channels; k++) fill(b.getChannelData(k), this.c.sampleRate);
    return b;
  }

  /** One short sound: a grain of noise through a narrow window, and if wanted a little body below it. */
  private grain(at: number, loud: number, pitch: number, long: number, body = 0, side = 0) {
    const { c } = this;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = pitch;
    f.Q.value = 2.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + 0.0012);
    g.gain.exponentialRampToValueAtTime(1e-4, at + long);
    let end: AudioNode = g;
    if (side && 'createStereoPanner' in c) {
      const p = c.createStereoPanner();
      p.pan.value = side;
      g.connect(p);
      end = p;
    }
    s.connect(f).connect(g);
    end.connect(this.out);
    s.start(at, Math.random() * 1.8, long + 0.02);
    if (body) {
      const o = c.createOscillator();
      const h = c.createGain();
      o.frequency.setValueAtTime(body, at);
      o.frequency.exponentialRampToValueAtTime(body * 0.62, at + 0.03);
      h.gain.setValueAtTime(loud * 0.5, at);
      h.gain.exponentialRampToValueAtTime(1e-4, at + 0.045);
      o.connect(h).connect(this.out);
      o.start(at);
      o.stop(at + 0.06);
    }
  }
  /** Struck glass: a tone, and two that do not quite fit it. */
  private ring(at: number, pitch: number, loud: number, long: number) {
    const { c } = this;
    for (const [k, share, dies] of [[1, 1, 1], [2.76, 0.35, 0.45], [5.4, 0.12, 0.2]]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = pitch * k;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * share, at + 0.002);
      g.gain.exponentialRampToValueAtTime(1e-4, at + long * dies);
      o.connect(g).connect(this.out);
      o.start(at);
      o.stop(at + long * dies + 0.03);
    }
  }
  /** Something that goes on: noise in a loop, whose loudness and colour follow. */
  private loop(name: string, make: () => AudioBuffer, loud: number, colour = 0, soft = 0.07) {
    const { c } = this;
    let l = this.loops.get(name);
    if (!l) {
      if (loud <= 0) return;
      const src = c.createBufferSource();
      src.buffer = make();
      src.loop = true;
      const gain = c.createGain();
      gain.gain.value = 0;
      const tone = c.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = colour || 12000;
      src.connect(tone).connect(gain).connect(this.out);
      src.start();
      l = { gain, tone, src };
      this.loops.set(name, l);
    }
    l.gain.gain.setTargetAtTime(loud, c.currentTime, soft);
    if (colour) l.tone!.frequency.setTargetAtTime(colour, c.currentTime, soft);
  }
  /** Adds so many drops to three seconds of sound: each a tiny ring that dies at once. */
  private drip(d: Float32Array, many: number, loud: number) {
    const rate = this.c.sampleRate;
    for (let n = 0; n < many; n++) {
      const w = (2 * Math.PI * (1500 + 6200 * Math.random() ** 1.6)) / rate;
      const long = (0.0025 + 0.012 * Math.random()) * rate;
      // every value follows from the two before it: a sine and a power for each of them would take twenty times as long
      const dies = Math.exp(-1 / long);
      const [k, q] = [2 * dies * Math.cos(w), dies * dies];
      let was = 0;
      let is = loud * (0.15 + Math.random() ** 4) * dies * Math.sin(w);
      let at = Math.floor(Math.random() * d.length);
      for (let i = 1; i < long * 5; i++) {
        if (++at >= d.length) at = 0;
        d[at] += is;
        const next = k * is - q * was;
        was = is;
        is = next;
      }
    }
  }
  /** The rain: whatever has not been made yet is made now. */
  private rain(name: keyof typeof RAIN): AudioBuffer {
    const [many, loud] = RAIN[name];
    return this.made.get(name) ?? this.buffer(3, (d) => this.drip(d, many * 3, loud), 2);
  }
  /** Rain is made of many thousand drops. They are worked out a few at a time as soon as there is sound, so that nobody has to wait for them later. */
  async prepare() {
    for (const [name, [many, loud]] of Object.entries(RAIN)) {
      const b = this.buffer(3, () => {}, 2);
      for (let k = 0; k < 2; k++)
        for (let left = many * 3; left > 0; left -= 400) {
          this.drip(b.getChannelData(k), Math.min(400, left), loud);
          await new Promise((r) => setTimeout(r, 12));
        }
      this.made.set(name, b);
    }
  }
  private made = new Map<string, AudioBuffer>();

  hear(what: Heard, much = 0, more = 0) {
    const { c } = this;
    const t = c.currentTime;
    if (what === 'tick') {
      if (t - this.last < 0.016) return;
      this.last = t;
      this.grain(t, 0.10 + 0.05 * much, 3300 + 500 * Math.random(), 0.016, 210);
    } else if (what === 'tune') {
      // much: how bright the lamp is, more: how bright it should be; both 0: let go
      if (!this.tones) {
        if (!much && !more) return;
        const [a, b, ga, gb] = [c.createOscillator(), c.createOscillator(), c.createGain(), c.createGain()];
        a.type = b.type = 'triangle';
        a.frequency.value = b.frequency.value = 220;
        ga.gain.value = gb.gain.value = 0;
        const soft = c.createBiquadFilter();
        soft.type = 'lowpass';
        soft.frequency.value = 900;
        a.connect(ga).connect(soft);
        b.connect(gb).connect(soft);
        soft.connect(this.out);
        a.start();
        b.start();
        this.tones = { a, b, ga, gb };
      }
      const { b, ga, gb } = this.tones;
      ga.gain.setTargetAtTime(more ? 0.035 : 0, t, more ? 0.12 : 0.3);
      gb.gain.setTargetAtTime(more ? 0.012 + 0.05 * clamp(much) : 0, t, more ? 0.05 : 0.3);
      if (more) b.frequency.setTargetAtTime(220 * 2 ** ((much - more) * 0.42), t, 0.02);
    } else if (what === 'match') {
      [440, 660, 880].forEach((f, i) => {
        for (const [k, loud, long] of [[1, 0.09, 1.5], [2.005, 0.035, 0.8], [3.01, 0.012, 0.4]]) {
          const o = c.createOscillator();
          const g = c.createGain();
          const at = t + i * 0.085;
          o.frequency.value = f * k;
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(loud * (1 - i * 0.22), at + 0.006);
          g.gain.exponentialRampToValueAtTime(1e-4, at + long);
          o.connect(g).connect(this.out);
          o.start(at);
          o.stop(at + long + 0.05);
        }
      });
    } else if (what === 'turned') {
      // much: how many dials, more: how far they turned (0 to 1)
      const n = Math.min(46, Math.ceil(much));
      const loud = (0.05 + 0.1 * clamp(more)) / Math.max(1, n / 5) ** 0.18;
      for (let i = 0; i < n; i++) this.grain(t + Math.random() * (n < 5 ? 0.05 : 0.13), loud * (0.4 + Math.random()), 2300 + 3600 * Math.random(), 0.012 + 0.01 * Math.random(), n < 5 ? 190 : 0, Math.random() * 1.4 - 0.7);
    } else if (what === 'rain') {
      // much: how many nudges (0 to 1), more: how wrong it still is (0 to 1)
      const wrong = clamp(more * 1.5);
      this.loop('pour', () => this.rain('pour'), much * wrong * 0.55, 5200 + 5000 * wrong, much ? 0.16 : 0.32);
      this.loop('drip', () => this.rain('drip'), much * (0.16 + 0.34 * wrong), 9000, much ? 0.16 : 0.5);
    } else if (what === 'letter') {
      this.letters++;
      this.grain(t, much ? 0.022 : 0.05 + 0.02 * Math.random(), much ? 1100 : 2100 + 700 * Math.random(), 0.02, much ? 120 : 260, 0.25);
    } else if (what === 'pen') {
      this.loop('pen', () => this.noise, clamp(much) * 0.05, 1500 + 1700 * clamp(much), much ? 0.03 : 0.05);
    } else if (what === 'dot') {
      this.grain(t, 0.12, 900 + 200 * Math.random(), 0.03, 300);
    } else if (what === 'pulled') {
      // a globe of glass that comes loose; the fewer are left (much: 1 to 0), the higher it rings
      if (t - this.last < 0.03) return;
      this.last = t;
      const step = [0, 2, 4, 7, 9][Math.floor(Math.random() * 5)] + 12 * Math.floor((1 - much) * 1.99);
      this.ring(t, 740 * 2 ** (step / 12), 0.05, 0.42);
    } else if (what === 'fell') {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(96, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + 0.75);
      o.connect(g).connect(this.out);
      o.start(t);
      o.stop(t + 0.8);
      for (let i = 0; i < 22; i++) {
        const at = t + 0.03 + 0.85 * (i / 22) ** 1.4 + 0.03 * Math.random();
        if (i % 3) this.grain(at, 0.055 * (1 - i / 30), 2600 - 70 * i, 0.03, 0, Math.random() * 1.4 - 0.7);
        else this.ring(at, 1500 - 45 * i, 0.024, 0.2);
      }
    } else if (what === 'right') {
      this.ring(t, 784, 0.055, 0.5);
      this.ring(t + 0.07, 1175, 0.04, 0.6);
    } else if (what === 'wrong') {
      this.ring(t, 233, 0.07, 0.35);
    } else if (what === 'wind') {
      this.loop('wind', () => this.noise, clamp(much) * 0.13, 130 + 900 * clamp(much) ** 1.5, 0.18);
    } else if (what === 'sea') {
      this.loop('sea', () => this.rain('sea'), much * 0.17, 3400, 0.9);
    }
  }
}
