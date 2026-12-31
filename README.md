# NeuralNudge

What AI is, to touch. **[Open it](https://nickcason.github.io/neural-nudge/)**

![Three dials like lens rings in black glass. The lamp above them is too bright, and blue light runs back down to each of them.](public/og.jpg)

*The lamp was too bright. Every dial with light on it is told so, and turns a little.*

It starts with one dial and one lamp. Light comes from below, the dial lets a part of it through, and that is a
multiplication. From there it is one long pull back:

| dials | |
| ---: | --- |
| 1 | Turn it until the lamp is as bright as its ring. |
| 3 | The same three dials have to get two pictures right. First by hand, then they do it alone. |
| 785 | One dial for every point of a picture. Hold *Nudge*, and a 3 appears in the dials. Nobody drew it. |
| 7,850 | Ten plates, ten lamps. Write a digit and it is read. Write a letter and it is taken for a digit all the same. |
| 101,770 | Lamps that feed lamps. |
| 226,725 | A second network learns to write from *Alice in Wonderland*, one guessed letter after the other. |
| 175,000,000,000 | As many as GPT-3 had. Every one of them can be visited, and each does one multiplication. |

Four of the stops can be played with, and what wins the game is what the stop is about:

- **[Your own sign](https://nickcason.github.io/neural-nudge/#your-own-sign)** (785): draw a heart, a star or your initial
  five times, then choose what the plate is shown. With nothing but yours it says yes to nearly everything, with nothing but
  what others wrote it forgets yours, in turns it learns both. Then somebody else tries to read your sign in the dials.
- **[Two dots](https://nickcason.github.io/neural-nudge/#two-dots)** (7,850): make the ten plates say a 4 with as few dots
  as possible. Two are enough for most digits, because a lamp only adds up light.
- **[Pull the lamps](https://nickcason.github.io/neural-nudge/#pull-the-lamps)** (101,770): take lamp after lamp out of the
  reader, as long as it still reads 80 of 100. About eighty of the 128 can go without anybody looking closely. Nudge in
  between, and the others take over: then about ten will do.
- **[Next letter](https://nickcason.github.io/neural-nudge/#next-letter)** (226,725): you and a new writer guess the same
  twenty letters of a page it has never seen. It learns while you think.

If the plates know too little to be played with, they learn for a moment first. Apart from that a game leaves the visitor's
own networks alone: they are put back exactly as they were.

## What is true about it

Everything. There are three rules and no others, not even hidden ones ([`src/net/net.ts`](src/net/net.ts)):

- **Multiply**: a dial times the light below it.
- **Add**: a lamp gathers what comes through its dials. It cannot be darker than dark nor brighter than full.
- **Nudge**: every dial turns by *step × what its lamp was short of × the light it had*. Lamps in the middle are told by
  the lamps they feed, in the same way.

The networks learn while you watch, in the page, on your device, from real handwriting and a real book. The sum on the
screen is the sum that is used. The number on the screen is the number of dials on the table, at every moment of the way;
a test adds them up to 175,000,000,000. The settings of GPT-3 were never published, so the plain repeats the visitor's own
two networks 771,860 times, plus a corner of one more. That is said in the app as well.

## How it is made

- [`src/net/`](src/net) — the network, its lessons, and a worker that gives them away from the page.
- [`src/story/`](src/story) — what lies where ([`table.ts`](src/story/table.ts), [`poses.ts`](src/story/poses.ts)), the
  reader, the writer, the way over the plain ([`flight.ts`](src/story/flight.ts)), the sounds, and the one who directs it
  all ([`story.svelte.ts`](src/story/story.svelte.ts)).
- [`src/view/`](src/view) — WebGL2 without a library. The dial is not a model but a formula: an iris whose open *area* is
  its value, correct for any eye. The plain has no geometry either: every pixel works out which copy, which plate and which
  dial it looks at.
- [`src/games/`](src/games) — the rules of the three games, each a few lines that can be tested without a picture, and how
  they are played on the table ([`play.svelte.ts`](src/games/play.svelte.ts)).
- [`src/words.ts`](src/words.ts) — every sentence, in one place.

Svelte 5, TypeScript, Vite. No other runtime dependency, no server, no tracking; it works offline once it has loaded.

```sh
npm install
npm run dev
npm test             # the rule against trying it out, the count of dials, every chapter on every screen
npm run build        # type check and build to dist/
```

Against a running build: `node tools/e2e.cjs <address> chromium|firefox|webkit wide|phone` goes through everything the way a
visitor would, `tools/games.cjs` plays the games, `tools/axe.cjs` checks the accessibility rules, `tools/contrast.mjs` measures every word against the picture
behind it, `tools/offline.cjs` pulls the plug. `node tools/comeback.cjs <folder of the version before> <folder of the new one>` comes back just after a new version went out.

## Sources

- Handwriting: [EMNIST](https://www.nist.gov/itl/products-and-services/emnist-dataset), US National Institute of Standards
  and Technology; Cohen, Afshar, Tapson, van Schaik, [2017](https://arxiv.org/abs/1702.05373).
  [`tools/data/digits.py`](tools/data/digits.py) picks 9,000 digits to learn from, 1,000 to be tried on, and 208 letters.
- The book: Lewis Carroll, [Alice's Adventures in Wonderland](https://www.gutenberg.org/ebooks/11), 1865.
- 175 billion: Brown and others, [Language Models are Few-Shot Learners](https://arxiv.org/abs/2005.14165), 2020.
- Typeface: [Recursive](https://www.recursive.design/) by Arrow Type, SIL Open Font License.

The first version, a game of 17 levels that ended with a cart finding a lamp, is the commit tagged `before-the-table`.
