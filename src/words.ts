/** What the page says, chapter by chapter: one thought at a time, in plain words, never longer than a phone has room for. */
import { ui } from './story/story.svelte';
import { AT } from './story/table';

export const NAMES = ['one dial', 'three dials', 'one plate', 'ten plates', 'lamps that feed lamps', 'it writes', 'the plain'];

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
      if (seen) return 'These are its own words, one guessed letter after the other. The longer you hold, the better.';
      return 'Now the lamps stand for letters. The same rule, one task: guess the next letter. Hold Nudge.';
    default:
      if (ui.moving || (ui.down && !ui.spot)) return '';
      if (ui.spot?.home) return ui.spot.dial ? 'Your first dial, where you left it. No light ever falls in this corner, so no nudge turned it.' : 'Your first dial. Nobody has turned it yet.';
      if (ui.spot) return 'One of 175 billion. It multiplies, like your first one. There is nothing else in here.';
      return 'GPT-3 had this many in 2020. Its own were never published: these are yours, repeated. Touch one.';
  }
}
