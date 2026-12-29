/**
 * The games on the table. Each has a stop of the walk to itself for a while and gives it back exactly as it was. What
 * wins a game is always what the stop is about: choosing what it is shown, reading the dials, spreading what is known,
 * guessing the next letter.
 */
import { story, ui } from '../story/story.svelte';
import { NextLetter } from './next-letter';
import { OwnSign } from './own-sign';
import { PullTheLamps } from './pull-the-lamps';
import { type Name, play, STOP } from './state.svelte';
import { TwoDots } from './two-dots';

export { gameAt, type Name, play, STOP, won } from './state.svelte';

class Games {
  sign: OwnSign | null = null;
  dots: TwoDots | null = null;
  pull: PullTheLamps | null = null;
  letters: NextLetter | null = null;

  start(name: Name) {
    if (ui.at !== STOP[name] || ui.moving || !ui.ready || !ui.book || !ui.taught) return;
    story.stop();
    play.on = name;
    this.sign = name === 'sign' ? new OwnSign() : null;
    this.dots = name === 'dots' ? new TwoDots() : null;
    this.pull = name === 'pull' ? new PullTheLamps() : null;
    this.letters = name === 'letters' ? new NextLetter() : null;
    story.play((this.sign ?? this.dots ?? this.pull ?? this.letters)!);
  }
  stop() {
    story.stop();
  }
}
export const games = new Games();
