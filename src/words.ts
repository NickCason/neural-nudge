/** What the page says, chapter by chapter: one thought at a time, in plain words. */
import { ui } from './story/story.svelte';
import { AT } from './story/table';

export const NAMES = ['one dial', 'three dials', 'one plate', 'ten plates', 'lamps that feed lamps', 'it writes', 'the plain'];

export function words(): string {
  switch (ui.at) {
    case 0:
      return ui.done[0]
        ? 'That was a multiplication. A dial lets a part of the light through. No dial ever does anything else.'
        : 'Turn the dial until the lamp is as bright as its ring.';
    case 1:
      if (ui.done[1]) return ui.seen[1] ? 'Nobody told a dial where to go. Each one only knew: was there light on me, and was the lamp too dark or too bright?' : 'You have just trained it, by hand. Now start over, hold Nudge, and watch them do it alone.';
      if (ui.seen[1]) return 'Too dark? Too bright? Every dial with light on it turns a little, the way that would have helped. Dials in the dark stay put.';
      return 'The first picture should light the lamp. The second should leave it dark. The same three dials have to manage both.';
    case 2:
      if (ui.seen[2] >= 6) return 'Look into the dials. Nobody painted that 3. Many small nudges did.';
      if (ui.painted) return 'Amber adds light, blue takes it away. When you have had enough of painting, hold Nudge.';
      return 'A dial under every point of a picture. The lamp should shine for a 3 and stay dark for everything else.';
    case 3:
      if (ui.mine && ui.done[3]) return ui.says < 0 ? 'All dark: nothing in it looks like a digit to these dials.' : 'Now write a letter, a T or a U. It will call it a digit and shine, because digits are all it has.';
      if (ui.done[3]) return 'Your turn: write a digit on the pad. The brightest lamp is its answer.';
      return `Ten plates, one for each digit. The brightest lamp is the answer. ${ui.seen[2] ? 'Only the 3 has learned anything so far' : 'They know nothing yet'}: hold Nudge.`;
    case AT.writer:
      if (ui.next) return 'It sees eight letters of an old book and has to guess the next one. The ring shows which it was.';
      if (ui.seen[5] > 60000) return 'It has never been told what a word is. It guesses the next letter, takes its guess, and guesses again.';
      if (ui.seen[5]) return 'These are its own words, one guessed letter after the other. Keep holding: it is still reading.';
      return 'Now the lamps stand for letters. 124,955 more dials, the same rule, and one task: guess the next letter. Hold Nudge.';
    case AT.plain:
      if (ui.spot?.home) return 'Your first dial, still where you left it. No picture ever has light in this corner, so no nudge ever turned it.';
      if (ui.spot) return 'One of 175 billion. It lets a part of the light through. No dial here does anything else.';
      if (ui.down) return '';
      if (ui.moving) return '';
      return 'So many dials had GPT-3 in the year 2020. Its own are a secret; these are yours, repeated. Touch it anywhere.';
    default:
      if (ui.mine && ui.seen[4]) return 'Your picture goes to 128 lamps, and those lamps are the picture for the last ten.';
      if (ui.done[4]) return 'Every plate has found something of its own to look for. Nobody chose what. Write something.';
      return 'Lamps can feed other lamps. What the first 128 look for is not up to anybody. Hold Nudge.';
  }
}
