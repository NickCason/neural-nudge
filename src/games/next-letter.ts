/** Next letter, on the table. The rules are in letters.ts. */
import { read, WINDOW } from '../net/lesson';
import type { Part } from '../story/poses';
import { type Game, story, ui } from '../story/story.svelte';
import { AT, grids, placeOf } from '../story/table';
import { newNet, spell } from '../story/writer';
import { type Aim, fitAll, type V3 } from '../view/camera';
import { Duel } from './letters';
import { back, calm, keep, mark, play } from './state.svelte';

export class NextLetter implements Game {
  readonly rings = false;
  readonly may = false;
  private own = { net: story.writer.net, window: story.writer.window.slice(), text: story.writer.text };
  private was = mark(AT.writer);
  private duel = new Duel(story.book!);
  /** The page can be read up to here. */
  private upto = 0;
  private due = 0;
  private left = 0;

  begin() {
    this.again();
  }
  /** A new page, and a new writer that knows nothing. */
  again() {
    const { writer, school } = story;
    school.drop();
    this.duel = new Duel(story.book!);
    this.upto = this.duel.start + (calm() ? this.duel.at - this.duel.start : 12);
    writer.net = newNet(11 + Math.floor(Math.random() * 9999));
    writer.wished = -1;
    writer.secret = true;
    story.lines = 0;
    story.dirty = true;
    Object.assign(play.letters, { phase: 'run', round: 0, you: 0, it: 0, answer: '', yours: '', its: '', end: '', own: '', read: 0, time: 0 });
    school.teach('writer', writer.net, 0, 300, 1300);
    this.see();
    story.wake();
  }
  private see() {
    const { letters } = story.book!;
    play.letters.text = spell(letters.subarray(Math.max(this.duel.start, this.upto - 260), this.upto));
    story.writer.window.set(letters.subarray(this.upto - WINDOW, this.upto));
  }
  /** The visitor has chosen: 0 to 25 are the letters, 26 is the space. */
  guess(letter: number) {
    const l = play.letters;
    if (l.phase !== 'ask') return;
    const { writer, book } = story;
    const { duel } = this;
    read(writer.net, book!.letters, duel.at - WINDOW);
    const its = writer.net.says;
    const right = duel.answer;
    duel.say(letter, its);
    Object.assign(l, { phase: 'show', round: duel.round, you: duel.you, it: duel.it, answer: spell([right]), yours: spell([letter]), its: its < 0 ? '' : spell([its]) });
    writer.secret = false;
    writer.wished = right;
    this.left = letter === right && its === right ? 1 : 1.6;
    story.heard(letter === right ? 'right' : 'wrong');
    story.wake();
  }
  down() {
    return false;
  }
  move() {}
  up() {}
  shape() {
    return '';
  }
  /** It learns while the visitor thinks, not while they are away. */
  pause() {
    story.school.stop();
  }
  step(dt: number) {
    const l = play.letters;
    const { writer, school } = story;
    if (!school.open && l.phase !== 'over') school.teach('writer', writer.net, ui.seen[AT.writer], 1300, 1300);
    l.read = ui.seen[AT.writer];
    if (l.phase !== 'over') l.time += dt;
    if (l.phase === 'run') {
      const end = this.duel.at;
      this.due += dt * 26;
      for (; this.due >= 1 && this.upto < end; this.due--) {
        this.upto++;
        story.heard('letter', story.book!.letters[this.upto - 1] === 26 ? 1 : 0);
      }
      this.due = Math.min(this.due, 1);
      this.see();
      if (this.upto >= end) l.phase = 'ask';
    } else if (l.phase === 'show' && (this.left -= dt) <= 0) {
      writer.wished = -1;
      writer.secret = true;
      if (this.duel.over) {
        l.phase = 'over';
        school.stop();
        writer.secret = false;
        writer.window.set(story.book!.letters.subarray(this.upto - WINDOW + 1, this.upto + 1));
        writer.text = '';
        l.end = spell(story.book!.letters.subarray(this.upto - 11, this.upto + 1)).replace(/^\S*\s/, '');
        this.due = -26; // a breath, so that one can read who has won
        const [you, it] = play.best.letters;
        if (l.you - l.it > you - it || !you) {
          play.best.letters = [l.you, l.it];
          keep();
        }
        if (l.you > l.it) story.heard('match');
      } else {
        l.phase = 'run';
        this.due = 0;
      }
    }
    if (l.phase !== 'over') return true;
    // it takes its own guess for the next letter, and goes on from there
    if (l.own.length >= 110 && l.own.endsWith(' ')) return false;
    if (this.due < 0) this.due = Math.min(0, this.due + dt * 26);
    else if (writer.write(dt, 15)) {
      l.own = writer.text;
      story.heard('letter', l.own.endsWith(' ') ? 1 : 0);
    }
    return true;
  }
  wish() {
    return 0;
  }
  dress() {}
  view(w: number, h: number, part: Part): Aim {
    const [, , desk, last] = grids(w < h);
    const see: V3[] = [];
    for (let j = 0; j < last.n; j += w < h ? 1 : 13) {
      const [x, z] = placeOf(last, j);
      const { y, z: b, r } = last.lamp;
      see.push([x - r * 1.2, y, z + b], [x + r * 1.2, y, z + b], [x, y + r * 1.2, z + b]);
    }
    // the lamps are what counts here; of the desk behind which they stand, as much as there is room for
    see.push([desk.x + 7.5 * 32, 0, placeOf(desk, desk.row * (w < h ? 17 : 15))[1]]);
    return fitAll(see, part, { el: w < h ? 50 : 34, az: 0, fov: 34 }, w, h);
  }
  leave() {
    const { writer, school } = story;
    school.drop();
    Object.assign(writer, this.own);
    writer.wished = -1;
    writer.secret = false;
    story.lines = 90;
    back(AT.writer, this.was);
    play.on = null;
  }
}
