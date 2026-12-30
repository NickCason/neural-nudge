/** What the page says, chapter by chapter: one thought at a time, in plain words, never longer than a phone has room for. */
import { ROUNDS } from './games/letters';
import { type Name, play } from './games/play.svelte';
import { LEAST, WITH } from './games/pull';
import { FEW, FIVE, YES } from './games/sign';
import { ui } from './story/story.svelte';
import { AT } from './story/table';

export const NAMES = ['one dial', 'three dials', 'one plate', 'ten plates', 'lamps that feed lamps', 'it writes', 'the plain'];

/** What the games are called, in the middle of a sentence. */
export const GAMES: Record<Name, string> = { sign: 'your own sign', dots: 'two dots', pull: 'pull the lamps', letters: 'next letter' };
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const first = (s: string) => s[0].toUpperCase() + s.slice(1);
/** A 4, but an 8. */
export const aDigit = (d: number) => `${d === 8 ? 'an' : 'a'} ${d}`;
/** How many dials the reader has with so many lamps: ten are left when all are gone, the own ones of the last ten. */
const dials = (lamps: number) => (lamps * WITH + 10).toLocaleString('en-US');
export const dots = (n: number) => `${COUNT[n] ?? n} ${n === 1 ? 'dot' : 'dots'}`;

/** What is said in a game. Two lines on a phone, no more. */
export function rules(): string {
  if (play.on === 'sign') {
    const { phase, marks, taken, knows, last, hold, turns, verdict, tries, inAt } = play.sign;
    const lit = marks.filter((m) => m.light > YES).length;
    if (phase === 'draw') {
      if (!marks.length) return 'Draw a sign of your own on the pad: a heart, a star, your initial. Five times in all.';
      return marks.length === FIVE - 1 ? 'Once more. It learns from what stays the same in all five.' : `${first(COUNT[FIVE - marks.length])} more. It does not matter if they differ a little.`;
    }
    if (phase === 'guest') {
      if (inAt) return `In, with try ${inAt}. What it was shown can be read in its dials, by anybody who has them.`;
      if (tries) return 'No. Look at the dials again: where is it amber, where is it blue?';
      return 'Now somebody who has not seen your sign: can they read it in the dials, and draw it?';
    }
    if (!last) return 'Now teach it. Hold Yours, and look into the dials.';
    if (verdict && !hold) return verdict === 'yes' ? (taken > FEW ? 'Yes. But it says yes to much that is not yours. Show it more of the others.' : 'Yes, it takes this for your sign. Was it? If not, it needs more of the others.') : 'No, it does not take this for your sign. If it was, show it yours again.';
    if (knows && turns > 1) return 'It knows yours and leaves the others out. Draw it again, and then something else.';
    if (last === 'yours' && turns > 6 && taken > FEW) return 'It cannot tell yours from what others write. A stranger sign is easier: nobody else has it.';
    if (last === 'yours') return lit < FIVE ? 'Each of your five turns the dials a little.' : `There it is, in the dials. But ${taken} of 100 others light the lamp too. Hold Others.`;
    if (lit === FIVE && taken <= FEW) return 'Let go in time: with nothing but others before its eyes, it forgets yours.';
    if (lit < FIVE) return 'Too much of the others: it forgets yours. It becomes what it is shown. Hold Yours.';
    return 'What others wrote should stay dark: digits and letters by hundreds of people.';
  }
  if (play.on === 'dots') {
    const { target: t, parts, solved, shown, fewest, rival } = play.dots;
    const n = parts.length;
    const all = play.best.dots.every((k) => k > 0);
    if (play.warming) return 'First they learn the digits a little better.';
    if (solved && shown) return `Like this. There is no ${t} here, only light on the right dials.`;
    if (solved && fewest && n > fewest) return `It says ${t}. But it can be done with ${dots(fewest)}.`;
    if (solved && all) return `All ten digits with ${play.best.dots.reduce((a, b) => a + b, 0)} dots, and not one digit among them.`;
    if (solved && play.best.dots.filter((k) => k > 0).length < 2) return `It sees no ${t}. It adds up light, and ${dots(n)} in the right ${n === 1 ? 'place is' : 'places are'} enough.`;
    if (solved) return `${first(dots(n))}, and it is as sure of ${aDigit(t)} as it can be.${n === fewest ? ' Fewer will hardly do.' : ''}`;
    if (rival >= 0) return `The ${t} shines, but so does the ${rival}. Nothing else may be as bright as the ${t}.`;
    if (n > 4) return `A dot can be pulled off the pad again.${fewest ? ` ${first(dots(fewest))} would be enough.` : ''}`;
    if (n) return `Drag the ${n > 1 ? 'dots' : 'dot'} and watch the lamp of the ${t}. Light helps where its plate is amber.`;
    return `Make the lamp of the ${t} as bright as its ring. Use as few dots as you can. Tap the pad.`;
  }
  if (play.on === 'pull') {
    const { left, last, over, right, nudged } = play.pull;
    if (play.warming) return 'First it learns to read.';
    if (over) return nudged ? `One too many. With ${last} lamps it still could: ${dials(last)} dials instead of ${dials(128)}.` : `One too many. With ${last} lamps it still could. Next time, hold Nudge in between.`;
    if (left === 128) return `Pull lamps out: tap one, or wipe over many. It must still read ${LEAST} of 100.`;
    if (nudged && left <= 40) return `${left} lamps do the work of 128. One way to make an AI small enough for a phone.`;
    if (right < 90) return 'It gets thin. Hold Nudge, and the others take over what you pulled out.';
    if (left > 98) return 'Go on. A plate that stays dim is hardly used.';
    return `${128 - left} are gone, and it hardly notices. No single lamp knows what a 3 is.`;
  }
  const { you, it, read, time } = play.letters;
  if (you === it) return `${you} each. It saw eight letters at a time and has read ${read.toLocaleString('en-US')} so far.`;
  if (you > it) return `You win. It saw eight letters at a time and learned for ${Math.round(time)} seconds. You have read for years.`;
  return `It wins, after ${read.toLocaleString('en-US')} letters. It never understood one of them.`;
}
/** What is said above the keys while the letters are guessed. */
export function round(): string {
  const { phase, round, answer, yours, its, read } = play.letters;
  const name = (l: string) => (l === ' ' ? 'a space' : l || 'nothing');
  if (phase === 'show') {
    if (yours === answer && its === answer) return 'Both right.';
    if (yours === answer) return `Right. It said ${name(its)}.`;
    if (its === answer) return `It was ${name(answer)}, and it knew.`;
    return `It was ${name(answer)}. It said ${name(its)}.`;
  }
  if (!round) return 'Which letter comes next? You see the page, it sees the last eight letters.';
  if (round === 1 || round > ROUNDS - 1) return `It learns while you think: ${read.toLocaleString('en-US')} letters so far.`;
  return `It has read ${read.toLocaleString('en-US')} letters by now.`;
}

export function words(): string {
  const seen = ui.seen[ui.at];
  switch (ui.at) {
    case AT.one:
      return ui.done[0] ? 'That was a multiplication: a dial lets a part of the light through. It never does anything else.' : 'Turn the dial until the lamp is as bright as its ring.';
    case AT.three:
      if (ui.done[1]) return seen ? 'No dial was told where to go. Each only knew its own light, and whether the lamp was too dark.' : 'You have just trained it, by hand. Now start over and hold Nudge: they can do it alone.';
      if (seen) return 'Too dark or too bright? Every dial with light on it turns a little, the way that would help.';
      return 'Picture one should light the lamp, picture two should not. The same three dials for both.';
    case AT.plate:
      if (seen >= 6) return 'Look into the dials. Nobody painted that 3; a few small nudges did.';
      if (ui.painted) return 'Amber adds light, blue takes it away. Had enough of painting? Hold Nudge.';
      return 'One dial for every point of a picture. The lamp should shine for a 3 and for nothing else.';
    case AT.ten:
      if (ui.mine && ui.done[3]) return ui.says < 0 ? 'All dark: to these dials, nothing in it looks like a digit.' : 'Now a letter, a T or a U. It will name a digit anyway: digits are all it has.';
      if (ui.done[3]) return 'Your turn: write a digit on the pad. The brightest lamp is its answer.';
      if (seen > 5) return 'Each picture nudges all ten plates: one lamp should have been brighter, the others darker.';
      return `Ten plates, ten answers: the brightest lamp wins. ${ui.seen[AT.plate] ? 'Only the 3 has learned so far.' : 'They know nothing yet.'} Hold Nudge.`;
    case AT.deep:
      if (ui.mine && seen) return 'Your picture lights 128 lamps, and those lamps are the picture for the last ten.';
      if (ui.done[4]) return 'Each plate has found something of its own to look for. Now write something.';
      return 'Lamps can feed other lamps. What the first 128 look for, nobody decides. Hold Nudge.';
    case AT.writer:
      if (ui.next) return 'Eight letters from an old book. Which one comes next? The ring shows the right answer.';
      if (seen > 60000) return 'It was never told what a word is. It guesses a letter, believes it, and guesses again.';
      if (seen) return 'Its own words, one guessed letter after the other. Hold longer, and they get better.';
      return 'Now the lamps stand for letters. The same rule, one task: guess the next letter. Hold Nudge.';
    default:
      if (ui.moving || (ui.down && !ui.spot)) return '';
      if (ui.spot?.home) return ui.spot.dial ? 'Your first dial, where you left it. No light ever falls in this corner, so no nudge turned it.' : 'Your first dial. Nobody has turned it yet.';
      if (ui.spot) return 'One of 175 billion. It multiplies, like your first one. There is nothing else in here.';
      return 'GPT-3 had this many in 2020. Its own were never published: these are yours, repeated. Touch one.';
  }
}
