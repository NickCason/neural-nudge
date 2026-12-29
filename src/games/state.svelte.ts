/** What the words on the screen may read while somebody plays, and what has been reached so far. */
import { AT, FRONT } from '../story/table';
import { ui } from '../story/story.svelte';
import { ORDER } from './dots';

export type Name = 'sign' | 'dots' | 'pull' | 'letters';
/** Where each of them is played. */
export const STOP: Record<Name, number> = { sign: AT.plate, dots: AT.ten, pull: AT.deep, letters: AT.writer };
export const gameAt = (stop: number): Name | null => (Object.keys(STOP) as Name[]).find((n) => STOP[n] === stop) ?? null;

/** What has been reached so far; it stays on this device. */
interface Kept {
  /** 1 once a lamp has known a sign of the visitor's own and left the others out. The sign itself is not kept. */
  sign: number;
  /** For every digit the fewest dots; 0: not yet. */
  dots: number[];
  /** The fewest lamps that still read well enough; 0: not played. */
  pull: number;
  /** Letters right, of twenty: the visitor's best game, and the writer's in it. */
  letters: [number, number];
}
const KEY = 'nn-games';
function kept(): Kept {
  const fresh: Kept = { sign: 0, dots: Array(10).fill(0), pull: 0, letters: [0, 0] };
  try {
    return { ...fresh, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return fresh;
  }
}

/** What the words on the screen may read. */
export const play = $state({
  on: null as Name | null,
  /** It learns a little first, or there would be nothing to play with. */
  warming: false,
  best: kept(),
  sign: {
    /** Five drawings first; then it is taught and asked; then somebody else tries to find the sign out. */
    phase: 'draw' as 'draw' | 'teach' | 'guest',
    /** The drawings, and how bright the lamp is for each of them. */
    marks: [] as { src: string; light: number }[],
    /** How many of 100 others light the lamp too. */
    taken: 0,
    /** It lights up for all five, and for hardly any other. */
    knows: false,
    /** The lever that is held, the one that was held last, and how often the visitor has changed over. */
    hold: '' as '' | 'yours' | 'others',
    last: '' as '' | 'yours' | 'others',
    turns: 0,
    /** How much of the pause is over after which a drawing is finished, 0 to 1. */
    wait: 0,
    /** What the lamp says to what lies there now. */
    light: 0,
    verdict: '' as '' | 'yes' | 'no',
    /** So many times somebody else has tried, and with which try they got in. */
    tries: 0,
    inAt: 0,
  },
  dots: {
    target: ORDER[0],
    /** What every dot gives the lamp, what its own dial adds, and what comes out. */
    parts: [] as number[],
    own: 0,
    light: 0,
    /** The brightest of the other lamps, if it is as bright as this one; otherwise -1. */
    rival: -1,
    solved: false,
    /** The solution was shown, not found. */
    shown: false,
    /** The shortest way the page has found; 0: none with four or fewer. */
    fewest: 0,
  },
  pull: {
    left: FRONT,
    dials: 0,
    /** How many times somebody has nudged in this game. */
    nudged: 0,
    /** It reads too little now; `right` is how much, `with_` how many lamps were there before the last one went. */
    over: false,
    last: 0,
    right: 0,
  },
  letters: {
    phase: 'run' as 'run' | 'ask' | 'show' | 'over',
    /** The page as far as it can be seen. */
    text: '',
    round: 0,
    you: 0,
    it: 0,
    answer: '',
    yours: '',
    its: '',
    /** When all is guessed, it writes on by itself: where the page ends, and what it adds. */
    end: '',
    own: '',
    /** So many letters it has been nudged with by now, and for how many seconds. */
    read: 0,
    time: 0,
  },
});
export const won = {
  get sign() {
    return play.best.sign > 0;
  },
  get dots() {
    return play.best.dots.some((n) => n > 0);
  },
  get pull() {
    return play.best.pull > 0 && play.best.pull <= FRONT / 2;
  },
  get letters() {
    return play.best.letters[0] > play.best.letters[1];
  },
};
export function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify(play.best));
  } catch {
    // then it is forgotten when the page is closed
  }
}

export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How far something goes in a moment of its way: the same at every frame rate. */
export const near = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

/** What the walk had reached at a stop, to be put back. */
export const mark = (c: number) => ({ seen: ui.seen[c], right: ui.right[c], done: ui.done[c] });
export function back(c: number, was: ReturnType<typeof mark>) {
  ui.seen[c] = was.seen;
  ui.right[c] = was.right;
  ui.done[c] = was.done;
}
