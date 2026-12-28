<script lang="ts">
  import { onMount } from 'svelte';
  import { ACROSS, LEARN, LETTERS, TEST } from './data/sheet';
  import { Pictures } from './net/pictures';
  import { DIALS, type Part } from './story/poses';
  import { CARDS, story, ui } from './story/story.svelte';
  import { NAMES, words } from './words';

  let canvas: HTMLCanvasElement;
  const num = (n: number) => n.toLocaleString('en-US');
  const two = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2).replace('-', '−'));

  /** The part of the screen the words leave free. */
  const part = (w: number, h: number, chapter: number): Part => {
    if (w < h) {
      const [top, foot] = [chapter < 2 ? 178 : 198, chapter === 1 ? 238 : 134];
      return [0.05, top / h, 0.95, 1 - foot / h];
    }
    const column = Math.max(300, Math.min(660, w * 0.27)) + Math.max(16, w * 0.026);
    return chapter === 4 ? [0.015, 0.045, 0.985, 0.9] : [(column + w * 0.02) / w, 0.05, 0.97, 0.91];
  };

  onMount(() => {
    const chapter = DIALS.indexOf(+location.hash.slice(1).replace(/\D/g, ''));
    (async () => {
      await Promise.race([document.fonts.load('600 40px "Recursive Variable"'), new Promise((r) => setTimeout(r, 1500))]);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); // the words first: asking for the card can take seconds
      await story.mount(canvas, part);
      if (chapter > 0) story.go(chapter);
      const img = new Image();
      img.src = `${import.meta.env.BASE_URL}data/digits.webp`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.width, img.height];
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.drawImage(img, 0, 0);
      story.give(new Pictures(x.getImageData(0, 0, c.width, c.height).data, c.width, LEARN + TEST + LETTERS, ACROSS));
    })();
    const onhash = () => {
      const i = DIALS.indexOf(+location.hash.slice(1).replace(/\D/g, ''));
      if (i >= 0) story.go(i);
    };
    addEventListener('hashchange', onhash);
    return () => removeEventListener('hashchange', onhash);
  });
  const go = (i: number) => {
    history.replaceState(null, '', `#${DIALS[i]}`);
    story.go(i);
  };
  const hold = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    story.press();
  };
  const key = (e: KeyboardEvent, on: boolean) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (on && !e.repeat) story.press();
    if (!on) story.let();
  };
  const score = $derived(
    ui.at === 2 || ui.at === 3 || ui.at === 4 ? (ui.seen[ui.at] || (ui.at === 2 && ui.painted) ? `${ui.right[ui.at]} of 100 right` : '') : '',
  );
  const told = $derived(ui.at === 1 ? (ui.seen[1] ? `${ui.seen[1]} ${ui.seen[1] === 1 ? 'nudge' : 'nudges'}` : '') : ui.seen[ui.at] ? `after ${num(ui.seen[ui.at])} ${ui.seen[ui.at] === 1 ? 'picture' : 'pictures'}` : '');
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<main class:last={ui.at === 4}>
  <div class="say">
    <h1><b>{num(ui.dials)}</b> {ui.dials === 1 ? 'dial' : 'dials'}</h1>
    <p class="line" aria-live="polite">{words()}</p>
    {#if score || told}<p class="score"><b>{score}</b>{#if score && told}{' '}{/if}<span>{told}</span></p>{/if}
  </div>

  <div class="do">
    {#if ui.terms.length}
      <p class="sum">
        {#each ui.terms as t, i}
          {#if i}<i>+</i>{/if}<span class="t"><span>{t.light % 1 < 0.004 ? Math.round(t.light) : two(t.light)}</span><i>×</i><span class={t.dial < -0.004 ? 'blue' : 'amber'}>{two(t.dial)}</span></span>
        {/each}
        {#if ui.more}<i>+</i><span class="more">{num(ui.more)} more</span>{/if}
        <i>=</i><b>{two(ui.out)}</b>
      </p>
    {/if}

    {#if ui.at === 1}
      <div class="cards">
        {#each CARDS as c, i}
          <button class="card" class:on={ui.card === i} aria-pressed={ui.card === i} onclick={() => story.pick(i)}>
            <span class="dots">{#each c.lights as l}<i class:lit={l > 0}></i>{/each}</span>
            <span class="want"><svg viewBox="-16 -16 32 32" width="34" height="34" aria-hidden="true"><circle r="14" fill="none" stroke={c.wish ? '#ffe9c4' : '#5d5850'} stroke-width={c.wish ? 3 : 1.4} /><circle r="10" fill={`rgb(255 214 150 / ${ui.cards[i]})`} stroke="#5d5850" stroke-width=".8" /></svg></span>
            <span class="what">{c.wish ? 'should shine' : 'should stay dark'}</span>
          </button>
        {/each}
      </div>
    {/if}

    <div class="keys">
      {#if ui.at > 0}
        <button class="nudge" class:held={ui.held} onpointerdown={hold} onpointerup={() => story.let()} onpointercancel={() => story.let()} onlostpointercapture={() => story.let()} onkeydown={(e) => key(e, true)} onkeyup={(e) => key(e, false)} onblur={() => story.let()} oncontextmenu={(e) => e.preventDefault()} disabled={ui.at > 1 && !ui.ready}>Nudge</button>
      {/if}
      {#if ui.at === 2 && !ui.moving}
        <span class="brush" role="group" aria-label="Paint the dials">
          <button class="a" class:on={ui.brush === 1} aria-pressed={ui.brush === 1} onclick={() => (ui.brush = 1)}><i></i>add</button>
          <button class="b" class:on={ui.brush === -1} aria-pressed={ui.brush === -1} onclick={() => (ui.brush = -1)}><i></i>take away</button>
        </span>
      {/if}
      {#if ui.at < DIALS.length - 1}
        <button class="next" class:now={ui.done[ui.at]} onclick={() => go(ui.at + 1)}>{num(DIALS[ui.at + 1])} dials</button>
      {/if}
      {#if ui.seen[ui.at] || (ui.at === 2 && ui.painted)}<button class="again" onclick={() => story.forget()} aria-label="Start over"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5.2 8.2A8 8 0 1 1 4 12.6M5 3.6v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg><span>start over</span></button>{/if}
    </div>
  </div>

  <nav aria-label="How many dials">
    {#each DIALS as d, i}
      <button class:here={ui.at === i} aria-current={ui.at === i ? 'step' : undefined} onclick={() => go(i)} aria-label={`${num(d)} ${d === 1 ? 'dial' : 'dials'}: ${NAMES[i]}`}><i></i><span>{num(d)}</span></button>
    {/each}
  </nav>
</main>
