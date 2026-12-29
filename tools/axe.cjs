// Accessibility rules (axe) in every chapter, wide and narrow.  node tools/axe.cjs [address]      (PLAYWRIGHT=<folder with node_modules> to borrow another project's)
const { createRequire } = require('node:module');
const { chromium } = createRequire((process.env.PLAYWRIGHT || __dirname) + '/')('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const base = process.argv[2] || 'http://127.0.0.1:5378/neural-nudge/';
const DIALS = [1, 3, 785, 7850, 101770, 226725, 175000000000];
(async () => {
  const dog = setTimeout(() => { console.error('watchdog'); process.exit(2); }, 400000);
  const b = await chromium.launch({ args: (process.env.GPU_ARGS || '--headless=new --no-sandbox').split(' ') });
  let bad = 0;
  const look = async (p, name) => {
    // the contrast of the words with the picture behind them is measured by tools/contrast.mjs: axe cannot see a picture
    const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
    bad += r.violations.length;
    console.log(`${name}: ${r.passes.length} passed, ${r.violations.length} violated`);
    for (const v of r.violations) console.log(`   ${v.id} (${v.impact}): ${v.help}\n     ` + v.nodes.slice(0, 3).map((n) => n.html.slice(0, 170) + (n.any[0] ? ' | ' + n.any[0].message.slice(0, 160) : '')).join('\n     '));
  };
  for (const [kind, w, h] of [['wide', 1600, 900], ['narrow', 390, 844]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
    await p.goto(base + '?diag=999');
    await p.waitForFunction(() => window.ui && ui.live && ui.ready && ui.book, null, { timeout: 60000 });
    for (const d of DIALS) {
      await p.evaluate((x) => { location.hash = '#' + x; }, d);
      await p.waitForTimeout(200);
      await p.waitForFunction(() => !ui.moving, null, { timeout: 40000 });
      await p.waitForTimeout(500);
      await look(p, `${kind} ${d}`);
    }
    for (const [name, d] of [['sign', 785], ['dots', 7850], ['pull', 101770], ['letters', 226725]]) {
      await p.evaluate((x) => { location.hash = '#' + x; }, d);
      await p.waitForTimeout(200);
      await p.waitForFunction((d) => ui.dials === d && !ui.moving, d, { timeout: 40000 });
      await p.waitForTimeout(300);
      await p.locator('.game').first().click();
      await p.waitForFunction(() => play.on && !play.warming && !ui.flying && (play.on !== 'letters' || play.letters.phase === 'ask'), null, { timeout: 40000 });
      if (name === 'sign') {
        await look(p, `${kind}, a sign to be drawn`);
        await p.evaluate(async () => { games.sign.borrow(23); for (const w of ['yours', 'others', 'yours', 'others', 'yours']) { games.sign.hold(w); await new Promise((r) => setTimeout(r, 1500)); games.sign.release(); await new Promise((r) => setTimeout(r, 700)); } });
      }
      if (name === 'dots') { await p.evaluate(() => games.dots.show()); await p.waitForFunction(() => play.dots.solved, null, { timeout: 9000 }); }
      if (name === 'pull') await p.evaluate(() => games.pull.blind(20));
      await look(p, `${kind}, playing ${name}`);
      if (name === 'sign') { await p.evaluate(() => games.sign.hand(true)); await look(p, `${kind}, the sign handed on`); }
      if (name === 'letters') { await p.evaluate(() => games.letters.guess(0)); await look(p, `${kind}, a letter guessed`); }
      if (name === 'pull') { await p.evaluate(() => { while (!play.pull.over) games.pull.blind(1); }); await look(p, `${kind}, one lamp too many`); }
    }
    await p.evaluate(() => { location.hash = '#175000000000'; });
    await p.waitForTimeout(200);
    await p.waitForFunction(() => ui.at === 6 && !ui.moving && !ui.flying, null, { timeout: 40000 });
    await p.evaluate(() => story.home());
    await p.waitForTimeout(300);
    await p.waitForFunction(() => !ui.flying, null, { timeout: 40000 });
    await look(p, `${kind}, home at the first dial`);
    await p.locator('.tools button').last().click();
    await p.waitForTimeout(300);
    await look(p, `${kind}, about`);
  }
  await b.close();
  clearTimeout(dog);
  console.log(bad ? `${bad} violations` : 'nothing violated');
  process.exit(bad ? 1 : 0);
})();
