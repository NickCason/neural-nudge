<script lang="ts">
  import { ui } from './story/story.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();
  let box: HTMLDialogElement;
  $effect(() => {
    if (open && !box.open) box.showModal();
    if (!open && box.open) box.close();
  });
  const words = [
    ['dial', 'weight, or parameter. “A model with 175 billion parameters” has 175 billion of them.'],
    ['lamp', 'neuron.'],
    ['from dark to full', 'activation function. This is about the simplest there is: less than nothing stays dark, more than full is just full.'],
    ['ring', 'target. What is missing between the lamp and its ring is the error, or loss.'],
    ['the wish running back', 'backpropagation: every lamp tells the lamps before it how much brighter or darker they should have been.'],
    ['nudge', 'one step of gradient descent. How far it turns a dial is the learning rate.'],
    ['holding Nudge', 'training.'],
    ['the 100 it is tried on', 'test set. It is never nudged with those.'],
    ['your five drawings', 'training data. What is in it, and what is missing from it, decides what a network becomes.'],
    ['others light it too', 'false positives.'],
    ['reading your sign in the dials', 'model inversion: working out from the weights what a network was trained with.'],
    ['two dots that pass for a 4', 'an adversarial example. Far larger networks can be fooled too; it only takes more care.'],
    ['pulling lamps', 'pruning. Nudging what is left is fine-tuning.'],
    ['guessing letter after letter', 'a language model. The ones you can chat with guess pieces of words instead of letters.'],
  ];
</script>

<dialog bind:this={box} onclose={() => (open = false)} onclick={(e) => e.target === box && box.close()} aria-labelledby="about-title">
  <div class="sheet">
    <button class="shut" onclick={() => box.close()} aria-label="Close"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>
    <h2 id="about-title">What engineers call it</h2>
    <dl>
      {#each words as [a, b]}<div><dt>{a}</dt><dd>{b}</dd></div>{/each}
    </dl>

    <h2>What is real here</h2>
    <p>All of it is worked out in this page, on your own device, while you watch. Nothing is recorded in advance, and nothing leaves the device. The sum on the screen is the sum that is used: multiply, add, keep between dark and full. There is no other formula, not even a hidden one.</p>

    <h2>What is not</h2>
    <p>The settings of GPT-3 were never published. So the plain repeats your own two networks 771,860 times, plus a corner of one more, until there are exactly 175,000,000,000 dials. Each copy looks at a picture and a line of text of its own.</p>
    <p>GPT-3 wires its dials more cleverly, and its lamps have softer edges. It was nudged with 300 billion pieces of text, not with one book. Multiplying, adding and nudging are the same.</p>

    <h2>Where it comes from</h2>
    <ul>
      <li>Handwriting: <a href="https://www.nist.gov/itl/products-and-services/emnist-dataset">EMNIST</a>, from the US National Institute of Standards and Technology; Cohen, Afshar, Tapson and van Schaik, <a href="https://arxiv.org/abs/1702.05373">2017</a>. 9,000 digits to learn from, 1,000 to be tried on, and 208 letters.</li>
      <li>The book: Lewis Carroll, <a href="https://www.gutenberg.org/ebooks/11">Alice’s Adventures in Wonderland</a>, 1865.</li>
      <li>GPT-3: Brown and others, <a href="https://arxiv.org/abs/2005.14165">Language Models are Few-Shot Learners</a>, 2020. The paper says 175 billion; its table says 174.6.</li>
      <li>Typeface: <a href="https://www.recursive.design/">Recursive</a>.</li>
    </ul>
    <p class="foot">NeuralNudge, by Nick Cason. <a href="https://github.com/NickCason/neural-nudge">How it is made</a>.{#if ui.flat || ui.failed} This browser did not let the page draw with WebGL2, so the table is drawn flat here, and nobody can fly down to the plain.{/if}</p>
  </div>
</dialog>
