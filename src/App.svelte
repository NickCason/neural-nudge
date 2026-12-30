<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import About from './About.svelte';
  import { Book } from './net/lesson';
  import type { Part } from './story/poses';
  import { AT, DIALS } from './story/table';
  import { Ears } from './story/sound';
  import { CARDS, story, ui } from './story/story.svelte';
  import type { Whose } from './games/own-sign';
  import { gameAt, games, type Name, play, STOP, won } from './games/play.svelte';
  import { FIVE, YES } from './games/sign';
  import { ROUNDS } from './games/letters';
  import { aDigit, GAMES, NAMES, round, rules, words } from './words';

  let canvas = $state<HTMLCanvasElement>();
  /** Each try gets a canvas of its own: one that has lost its card never gets another. */
  let tries = $state(0);
  let about = $state(false);
  const num = (n: number) => n.toLocaleString('en-US');
  const two = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2).replace('-', '−'));

  /** The part of the screen the words leave free. The numbers are those of app.css. */
  const part = (w: number, h: number, chapter: number, game = false): Part => {
    const guess = game && chapter === AT.writer;
    if (w < h) {
      const k = w > 600 ? 1.22 : 1;
      const [top, foot] = guess ? [h < 680 ? 222 : 246, 236] : [chapter < AT.plate ? 172 : gameAt(chapter) ? (w < 400 ? 220 : 212) : 190, chapter === AT.three ? 236 : chapter === AT.writer ? 176 : game && chapter === AT.deep ? 96 : game && chapter === AT.plate ? 140 : 132];
      return [0.05, (top * k) / h, 0.95, 1 - (foot * k) / h];
    }
    const low = h < 560;
    const column = (low ? Math.max(270, Math.min(330, w * 0.36)) : Math.max(300, Math.min(660, w * 0.27))) + Math.max(16, w * 0.026);
    if (low && chapter < AT.plain) return [(column + w * 0.02) / w, 0.05, 0.93, chapter === AT.writer && !guess ? 0.82 : 0.95];
    if (guess) return [(column + w * 0.03) / w, 0.07, 0.96, 0.95];
    if (chapter === AT.deep) return [0.015, 0.045, 0.985, 0.9];
    if (chapter === AT.plain) return [-0.04, 0.2, 1.04, 0.93];
    return [(column + w * 0.02) / w, 0.05, 0.97, chapter === AT.writer ? 0.8 : 0.91];
  };

  /* Sound: made when somebody touches the page for the first time, because no browser lets it sound before that. */
  let sound = $state(true);
  try {
    sound = localStorage.getItem('nn-sound') !== 'off';
  } catch {
    // no storage: it is on
  }
  let ac: AudioContext | null = null;
  let ears: Ears | null = null;
  function hear() {
    if (!ac) {
      try {
        const n = navigator as Navigator & { audioSession?: { type: string } };
        if (n.audioSession) n.audioSession.type = 'ambient'; // leaves other music alone and keeps quiet when the phone is silent
        ac = new AudioContext({ latencyHint: 'interactive' });
        ears = new Ears(ac);
        ears.mute(!sound);
        void ears.prepare();
      } catch {
        return;
      }
    }
    if (ac.state === 'suspended' && !document.hidden) void ac.resume();
  }
  function loud(yes: boolean) {
    sound = yes;
    try {
      localStorage.setItem('nn-sound', yes ? 'on' : 'off');
    } catch {
      // then it is forgotten
    }
    hear();
    ears?.mute(!yes);
  }

  const wanted = () => (asked() ? STOP[asked()!] : DIALS.indexOf(+location.hash.slice(1).replace(/\D/g, '')));
  /** A game has an address of its own as well. */
  const LINKS: Record<string, Name> = { '#your-own-sign': 'sign', '#two-dots': 'dots', '#pull-the-lamps': 'pull', '#next-letter': 'letters' };
  const asked = (): Name | undefined => LINKS[location.hash];
  let invited = $state<Name | undefined>(asked());
  $effect(() => {
    if (!invited || !ui.live || ui.at !== STOP[invited] || ui.moving || !ui.ready || !ui.book) return;
    const name = invited;
    untrack(() => {
      invited = undefined;
      games.start(name);
    });
  });
  let started = false;
  async function open(on: HTMLCanvasElement, n: number) {
    await Promise.race([document.fonts.load('600 40px "Recursive Variable"'), new Promise((r) => setTimeout(r, 1500))]);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, n * 250))); // the words first: asking for the card can take seconds
    if (on !== canvas) return;
    try {
      story.attach(on, n, n > 2, part);
      if (!started && wanted() > 0) story.go(wanted());
      started = true;
    } catch (e) {
      console.warn(e);
      again();
    }
  }
  function again() {
    story.detach();
    if (tries < 3) tries++; // the last one is drawn flat, without a card
    else ui.failed = true;
  }
  $effect(() => {
    if (canvas) void open(canvas, untrack(() => tries));
  });
  onMount(() => {
    story.lost = again;
    story.heard = (what, much, more) => ears?.hear(what, much, more);
    for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, hear, true);
    document.addEventListener('visibilitychange', () => (document.hidden ? void ac?.suspend() : ac && hear()));
    void (async () => {
      await story.fetch(`${import.meta.env.BASE_URL}data/digits.webp`);
      story.lend(Book.of(await (await fetch(`${import.meta.env.BASE_URL}data/alice.txt`)).text()));
    })();
    const onhash = () => {
      if (wanted() >= 0) story.go(wanted());
      invited = asked();
    };
    addEventListener('hashchange', onhash);
    return () => removeEventListener('hashchange', onhash);
  });
  /** Pointer events come all the same; but without this an iPhone takes a held finger for the wish to select a word. */
  const guard = (e: HTMLElement) => {
    const stop = (t: TouchEvent) => t.cancelable && t.preventDefault();
    e.addEventListener('touchstart', stop, { passive: false });
    return () => e.removeEventListener('touchstart', stop);
  };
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
  /* the games */
  const here = $derived(gameAt(ui.at));
  function toggle() {
    if (play.on) {
      history.replaceState(null, '', `#${DIALS[ui.at]}`);
      return games.stop();
    }
    hear();
    (document.activeElement as HTMLElement | null)?.blur(); // the space bar belongs to the game now
    games.start(here!);
  }
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm '];
  const code = (l: string) => (l === ' ' ? 26 : l.charCodeAt(0) - 97);
  /** One of the two levers of the sign game, held by a finger or by a key. */
  const lever = (whose: Whose) => (e: HTMLElement) => {
    const down = (p: PointerEvent) => {
      e.setPointerCapture?.(p.pointerId);
      games.sign?.hold(whose);
    };
    const up = () => games.sign?.release(whose);
    const key = (k: KeyboardEvent) => {
      if (k.key !== ' ' && k.key !== 'Enter') return;
      k.preventDefault();
      if (k.type === 'keyup') up();
      else if (!k.repeat) games.sign?.hold(whose);
    };
    const off = [guard(e), ...(['pointerup', 'pointercancel', 'lostpointercapture', 'blur'] as const).map((n) => (e.addEventListener(n, up), () => e.removeEventListener(n, up)))];
    e.addEventListener('pointerdown', down);
    e.addEventListener('keydown', key);
    e.addEventListener('keyup', key);
    return () => off.forEach((f) => f());
  };
  /** The visitor's own keyboard guesses too, unless it is just working on a button. */
  function type(e: KeyboardEvent) {
    if (!play.on || about || e.ctrlKey || e.metaKey || e.altKey) return;
    if (play.on === 'dots') {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!way) return;
      e.preventDefault();
      games.dots?.push(way[0], way[1]);
      return;
    }
    if (play.on !== 'letters') return;
    const l = e.key.toLowerCase();
    if (!/^[a-z ]$/.test(l) || (l === ' ' && (e.target as HTMLElement).closest?.('button'))) return;
    e.preventDefault();
    if (!e.repeat) games.letters?.guess(code(l));
  }
  /** A key that was clicked must not keep the focus: the space bar would press it again instead of being a space. */
  function choose(e: MouseEvent, l: string) {
    if (e.detail) (e.currentTarget as HTMLElement).blur();
    games.letters?.guess(code(l));
  }
  const page = $derived(play.letters.text);
  /** The page is longer than its place: then its first line fades. */
  let [high, room] = $state([0, 1]);

  const says = $derived(ui.mine && (ui.at === AT.ten || ui.at === AT.deep) && ui.seen[ui.at] > 0);
  const score = $derived(
    says ? (ui.says < 0 ? 'It says nothing' : `It says ${ui.says}`) :
    ui.at >= AT.plate && ui.at <= AT.writer && (ui.seen[ui.at] || (ui.at === AT.plate && ui.painted)) ? `${ui.right[ui.at]} of 100 right` : '',
  );
  const told = $derived(says ? (ui.says < 0 ? '' : `with ${Math.round(ui.sure * 100)} % light`) : ui.at === 1 ? (ui.seen[1] ? `${ui.seen[1]} ${ui.seen[1] === 1 ? 'nudge' : 'nudges'}` : '') : ui.seen[ui.at] ? `after ${num(ui.seen[ui.at])} ${ui.at === AT.writer ? 'letter' : 'picture'}${ui.seen[ui.at] === 1 ? '' : 's'}` : '');
</script>

{#key tries}<canvas bind:this={canvas} {@attach guard} aria-hidden="true"></canvas>{/key}

<div class="shade" class:on={ui.live && ui.at >= AT.writer} class:full={ui.down} class:guess={play.on === 'letters'} class:draw={play.on === 'sign' && play.sign.phase === 'draw'}></div>

<svelte:window onkeydown={type} />
<main class:deep={ui.at === AT.deep} class:plain={ui.at === AT.plain} class:play={play.on} class:guess={play.on === 'letters'}>
  <!-- the same dials for the keyboard and for those who do not see the scene -->
  {#if ui.live && !ui.moving && ui.at <= AT.three}
    {#each ui.grips as [x, y, r], i}
      <input class="grip" type="range" min="-1" max="1" step="0.01" value={ui.turned[i]} aria-label={ui.at === AT.one ? 'The dial' : `Dial ${i + 1} of 3`} aria-valuetext={`${two(ui.turned[i])}; the lamp is at ${two(ui.out)}, it should be at ${two(ui.at === AT.one ? 0.48 : CARDS[ui.card].wish)}`} style={`left:${x}px;top:${y}px;width:${2 * r}px;height:${2 * r}px`} oninput={(e) => story.turn(i, +e.currentTarget.value)} />
    {/each}
  {/if}
  <div class="col">
  <div class="say">
    {#if play.on === 'sign' && play.sign.phase === 'draw'}
      <h1><b>{play.sign.marks.length}</b> of {FIVE} drawings</h1>
    {:else if play.on === 'sign'}
      <h1><b>785</b> dials</h1>
    {:else if play.on === 'dots'}
      <h1><b>{play.dots.parts.length}</b> {play.dots.parts.length === 1 ? 'dot' : 'dots'} for {aDigit(play.dots.target)}</h1>
    {:else if play.on === 'pull'}
      <h1><b>{num(play.pull.dials)}</b> dials</h1>
    {:else if play.on === 'letters'}
      <h1><b>{play.letters.you}&thinsp;:&thinsp;{play.letters.it}</b> you and it</h1>
    {:else}
      <h1><b>{num(ui.dials)}</b> {ui.dials === 1 ? 'dial' : 'dials'}</h1>
    {/if}
    {#if play.on === 'letters' && play.letters.phase !== 'over'}
      <p class="page" class:long={high > room + 2} bind:clientHeight={room}><span bind:offsetHeight={high}><span>{page.slice(0, -8)}</span><b>{page.slice(-8)}</b><i class={play.letters.phase}>{play.letters.phase === 'show' ? (play.letters.answer === ' ' ? '␣' : play.letters.answer) : '\u00a0'}</i></span></p>
    {:else}
      <p class="line" aria-live="polite">{play.on ? rules() : words()}</p>
    {/if}
    {#if play.on === 'sign'}
      <p class="score" aria-live="polite">{#if play.sign.phase !== 'draw' && !play.sign.hold && play.sign.verdict}<b>It says {play.sign.verdict}</b>{' '}<span>with {Math.round(play.sign.light * 100)} % light</span>{:else if play.sign.phase === 'guest' && play.sign.tries}<b>{play.sign.tries} {play.sign.tries === 1 ? 'try' : 'tries'}</b>{/if}</p>
    {:else if play.on === 'dots'}
      {@const said = play.best.dots.filter((n) => n > 0)}
      <p class="score" aria-live="polite">{#if play.dots.solved && said.length}<b>{said.length} of 10 digits</b>{' '}<span>{said.reduce((a, b) => a + b, 0)} dots in all</span>{:else if play.dots.parts.length || play.warming}<b>{score}</b>{' '}<span>{told}</span>{/if}</p>
    {:else if play.on === 'pull'}
      <p class="score"><b>{play.pull.right} of 100 right</b>{' '}<span>{play.pull.left} lamps{#if play.best.pull}, best {play.best.pull}{:else}{' '}left{/if}</span></p>
    {:else if play.on === 'letters'}
      <p class="score">{#if play.letters.phase === 'over'}<b>{ROUNDS} letters</b>{' '}<span>it has read {num(play.letters.read)}</span>{:else}<b>letter {Math.min(ROUNDS, play.letters.round + (play.letters.phase === 'show' ? 0 : 1))} of {ROUNDS}</b>{/if}</p>
    {:else if ui.at > AT.one && ui.at < AT.plain}<p class="score" aria-live={says ? 'polite' : 'off'}><b>{score}</b>{#if score && told}{' '}{/if}<span>{told}</span></p>{/if}
    {#if here && !ui.moving && (ui.taught || !ui.ready)}
      <div class="chips">
      <button class="game" class:on={play.on} onclick={toggle} disabled={!ui.ready || !ui.book}>
        {#if play.on}<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>Stop playing
        {:else}<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">{#if here === 'sign'}<path d="M12 20C5.5 15.4 3.6 12 3.6 8.9A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 8.4 1.2C20.4 12 18.5 15.4 12 20z" fill="currentColor" />{:else if here === 'dots'}<circle cx="7.6" cy="15" r="4.1" fill="currentColor" /><circle cx="17" cy="8.4" r="4.1" fill="currentColor" />{:else if here === 'pull'}<circle cx="12" cy="8" r="5" fill="currentColor" /><path d="M12 13.6V17M6 21h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.2 3" />{:else}<path d="M4 20h9M17 20h3" stroke="currentColor" stroke-width="2" stroke-linecap="round" /><path d="M5.5 15.5L9 5l3.5 10.5M6.7 12h4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />{/if}</svg>Play: {GAMES[here]}{#if won[here]}<svg class="tick" viewBox="0 0 24 24" width="18" height="18" role="img" aria-label="won"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>{/if}{/if}
      </button>
      {#if play.on === 'sign' && play.sign.phase !== 'draw' && (play.sign.phase === 'guest' || (play.sign.knows && play.sign.turns > 1))}
        <button class="game" onclick={() => games.sign?.hand(play.sign.phase !== 'guest')}>{play.sign.phase === 'guest' ? 'Take it back' : 'Hand it on'}</button>
      {/if}
      </div>
    {/if}
  </div>

  {#if play.on === 'sign'}
  {@const s = play.sign}
  <div class="do">
    <div class="meters">
      <div class="marks" role="group" aria-label="Your five drawings">
        {#each Array(FIVE) as _, i}
          {@const m = s.marks[i]}
          {#if s.phase === 'guest'}<span class="mark none">?</span>
          {:else if m}<button class="mark" class:lit={m.light > YES} style:--g={s.phase === 'draw' ? 0.75 : m.light} onclick={() => games.sign?.tap(i)} aria-label={s.phase === 'draw' ? `Drawing ${i + 1}: take it away` : `Drawing ${i + 1}: the lamp is at ${Math.round(m.light * 100)} %`}><img src={m.src} alt="" draggable="false" /></button>
          {:else}<span class="mark none" style:--w={i === s.marks.length ? s.wait : 0}></span>{/if}
        {/each}
      </div>
      <p class="taken" class:off={s.phase !== 'teach' || !s.last}><b>{s.taken}</b><span>of 100 others<br />light it too</span></p>
    </div>
    <div class="keys">
      <button class="nudge" {@attach lever('yours')} class:held={s.hold === 'yours'} oncontextmenu={(e) => e.preventDefault()} disabled={s.phase !== 'teach'} aria-label="Yours: hold to nudge it with your five drawings">Yours</button>
      <button class="nudge cold" {@attach lever('others')} class:held={s.hold === 'others'} oncontextmenu={(e) => e.preventDefault()} disabled={s.phase !== 'teach' || !s.last} aria-label="Others: hold to nudge it with what others have written">Others</button>
      <button class="again" onclick={() => games.sign?.again()} disabled={!s.marks.length || s.phase === 'guest'} aria-label="Another sign"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5.2 8.2A8 8 0 1 1 4 12.6M5 3.6v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg><span>another sign</span></button>
    </div>
  </div>
  {:else if play.on === 'dots'}
  <div class="do">
    <p class="sum">
      {#if play.dots.parts.length && !play.warming}
        {#each play.dots.parts.slice(0, 3) as v, i}{#if i}<i>+</i>{/if}<span class={v < 0 ? 'blue' : 'amber'}>{two(v)}</span>{/each}
        {#if play.dots.parts.length > 3}<i>+</i><span class="more">{play.dots.parts.length - 3} more</span>{/if}
        <i>+</i><span class="more">own {two(play.dots.own)}</span><i>=</i><b>{two(play.dots.light)}</b>
      {/if}
    </p>
    <div class="keys">
      {#if play.dots.solved}{@const next = games.dots!.next()}<button class="next now" onclick={() => games.dots?.ask(next)}>{next === play.dots.target ? 'Now you' : `Now ${aDigit(next)}`}</button>
      {:else}<button class="next" onclick={() => games.dots?.show()} disabled={play.warming || !play.dots.fewest || play.dots.shown}>Show me</button>{/if}
      <button class="again" onclick={() => games.dots?.clear()} disabled={!play.dots.parts.length} aria-label="Clear the pad"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5.2 8.2A8 8 0 1 1 4 12.6M5 3.6v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg><span>clear the pad</span></button>
    </div>
  </div>
  {:else if play.on === 'pull'}
  <div class="do">
    <div class="keys">
      {#if play.pull.over}<button class="next now" onclick={() => games.pull?.again()}>All 128 again</button>
      {:else}<button class="nudge" {@attach guard} class:held={ui.held} onpointerdown={hold} onpointerup={() => story.let()} onpointercancel={() => story.let()} onlostpointercapture={() => story.let()} onkeydown={(e) => key(e, true)} onkeyup={(e) => key(e, false)} onblur={() => story.let()} oncontextmenu={(e) => e.preventDefault()} disabled={play.warming}>Nudge</button>{/if}
      <button class="next" onclick={() => games.pull?.blind()} disabled={play.warming || play.pull.over}>Pull ten blindly</button>
    </div>
  </div>
  {:else if play.on === 'letters'}
  <div class="do">
    {#if play.letters.phase === 'over'}
      <p class="own"><span>Now it writes on by itself, one guess after the other:</span> {play.letters.end}<b>{play.letters.own}</b></p>
      <div class="keys"><button class="next now" onclick={() => games.letters?.again()}>Another page</button></div>
    {:else}
      <p class="sum tell" aria-live="polite">{round()}</p>
      <div class="letters" role="group" aria-label="Which letter comes next?">
        {#each ROWS as row}
          <div>{#each row as l}<button class:space={l === ' '} class:answer={play.letters.phase === 'show' && play.letters.answer === l} class:yours={play.letters.phase === 'show' && play.letters.yours === l} class:its={play.letters.phase === 'show' && play.letters.its === l} aria-disabled={play.letters.phase !== 'ask'} aria-label={l === ' ' ? 'space' : l} onclick={(e) => choose(e, l)}>{l === ' ' ? 'space' : l}</button>{/each}</div>
        {/each}
      </div>
    {/if}
  </div>
  {:else}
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

    {#if ui.at === AT.three}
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
      {#if ui.at > AT.one && ui.at < AT.plain}
        <button class="nudge" {@attach guard} class:held={ui.held} onpointerdown={hold} onpointerup={() => story.let()} onpointercancel={() => story.let()} onlostpointercapture={() => story.let()} onkeydown={(e) => key(e, true)} onkeyup={(e) => key(e, false)} onblur={() => story.let()} oncontextmenu={(e) => e.preventDefault()} disabled={ui.at > AT.three && !(ui.at === AT.writer ? ui.book : ui.ready)}>Nudge</button>
      {/if}
      {#if ui.at === 2 && !ui.moving}
        <span class="brush" role="group" aria-label="Paint the dials">
          <button class="a" class:on={ui.brush === 1} aria-pressed={ui.brush === 1} onclick={() => (ui.brush = 1)}><i></i>add</button>
          <button class="b" class:on={ui.brush === -1} aria-pressed={ui.brush === -1} onclick={() => (ui.brush = -1)}><i></i>take away</button>
        </span>
      {/if}
      {#if ui.at === AT.plain && !ui.moving}
        {#if ui.down}<button class="next" class:now={!ui.spot?.home} onclick={() => story.surface()} disabled={ui.flying}>Back up</button>{/if}
        {#if ui.spot?.home}<button class="next now" onclick={() => (about = true)}>What engineers call it</button>{/if}
        {#if !ui.spot?.home && !ui.flat}<button class="next" class:now={!ui.down} onclick={() => story.home()} disabled={ui.flying}>My first dial</button>{/if}
      {/if}
      {#if ui.at < DIALS.length - 1}
        <button class="next" class:now={ui.done[ui.at]} onclick={() => go(ui.at + 1)}>{#if ui.at === AT.writer}175 billion<span class="unseen"> dials</span>{:else}{num(DIALS[ui.at + 1])} dials{/if}</button>
      {/if}
      <!-- always there, so that nothing moves under a finger when it is needed -->
      {#if ui.at > AT.one && ui.at < AT.plain}<button class="again" disabled={!((ui.seen[ui.at] > 0) || (ui.at === AT.plate && ui.painted) || (ui.at === AT.three && (ui.turned[1] || ui.turned[2])))} onclick={() => story.forget()} aria-label="Start over"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5.2 8.2A8 8 0 1 1 4 12.6M5 3.6v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg><span>start over</span></button>{/if}
    </div>
  </div>
  {/if}
  </div>

  {#if ui.at === AT.writer && !ui.moving && !play.on}
    <p class="strip" aria-hidden="true"><span>{ui.text.slice(0, -8)}</span><b>{ui.text.slice(-8)}</b>{#if ui.next}<i>{ui.next === ' ' ? '␣' : ui.next}</i>{:else}<i class="bar"></i>{/if}</p>
  {/if}

  {#if (ui.at === AT.ten || ui.at === AT.deep) && !ui.moving && ui.ready && !play.on}
    <div class="offhand" role="group" aria-label="Show it a picture without drawing one">
      {#each Array(10) as _, d}<button onclick={() => story.sample(d)}>{d}</button>{/each}<button onclick={() => story.letter()}>a letter</button>
    </div>
  {/if}

  {#if play.on === 'sign' && play.sign.phase === 'draw'}
    <div class="offhand" role="group" aria-label="Without drawing: take a letter as your sign, as five other people have written it">
      {#each 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' as l, i}<button onclick={() => games.sign?.borrow(i)}>{l}</button>{/each}
    </div>
  {:else if play.on === 'dots' && !play.warming}
    <div class="offhand" role="group" aria-label="Play with the keyboard">
      <button onclick={() => games.dots?.put()}>put down a dot, then move it with the arrow keys</button><button onclick={() => games.dots?.undo()}>take it away</button>
      {#each Array(10) as _, d}<button onclick={() => games.dots?.ask(d)} aria-label={`Make it say ${d}`}>{d}</button>{/each}
    </div>
  {:else if play.on === 'pull' && !play.warming && !play.pull.over}
    <div class="offhand" role="group" aria-label="Play with the keyboard"><button onclick={() => games.pull?.blind(1)}>pull one lamp, any of them</button></div>
  {:else if play.on === 'letters'}
    <p class="unseen" aria-live="polite">{play.letters.phase === 'ask' ? `… ${page.slice(-60)}: which letter comes next?` : ''}</p>
  {/if}

  <div class="tools">
    <button onclick={() => loud(!sound)} aria-pressed={sound} aria-label="Sound"><svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path d="M4 9.4v5.2h3.4L12 18.6V5.4L7.4 9.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />{#if sound}<path d="M15.2 9.3a4 4 0 0 1 0 5.4M17.8 6.8a7.6 7.6 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{:else}<path d="M15.6 9.6l4.8 4.8M20.4 9.6l-4.8 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{/if}</svg></button>
    <button onclick={() => (about = true)} aria-label="What engineers call it, and where it comes from"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M12 11v5.4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" /><circle cx="12" cy="7.6" r="1.25" fill="currentColor" /></svg></button>
  </div>

  <nav aria-label="How many dials">
    {#each DIALS as d, i}
      <button class:here={ui.at === i} aria-current={ui.at === i ? 'step' : undefined} onclick={() => go(i)} aria-label={`${num(d)} ${d === 1 ? 'dial' : 'dials'}: ${NAMES[i]}${gameAt(i) && won[gameAt(i)!] ? `, won at ${GAMES[gameAt(i)!]}` : ''}`}><i class:won={gameAt(i) && won[gameAt(i)!]}></i><span>{d > 1e9 ? '175 billion' : num(d)}</span></button>
    {/each}
  </nav>
</main>

<About bind:open={about} />
