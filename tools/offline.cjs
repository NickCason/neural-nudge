// Works without a network? Loads the finished build once, waits until everything is kept, goes offline, reloads and lets it learn.
//   node tools/offline.cjs <address of a build with its service worker>      (PLAYWRIGHT=<folder with node_modules> to borrow another project's)
const { createRequire } = require('node:module');
const { chromium } = createRequire((process.env.PLAYWRIGHT || __dirname) + '/')('playwright');
(async () => {
  const base = process.argv[2] || 'http://127.0.0.1:5381/neural-nudge/';
  setTimeout(() => { console.log('took too long'); process.exit(2); }, 120000);
  const b = await chromium.launch({ args: (process.env.GPU_ARGS || '--headless=new --no-sandbox').split(' ') });
  const c = await b.newContext({ viewport: { width: 1200, height: 700 } });
  const p = await c.newPage();
  await p.goto(base + '?diag=999');
  await p.waitForFunction(() => window.ui && ui.live && ui.ready && ui.book, null, { timeout: 40000 });
  console.log('service worker:', await p.evaluate(async () => ((await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 20000))])) ? 'active' : 'none')));
  await p.waitForTimeout(3000);
  const kept = await p.evaluate(async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(new URL(r.url).pathname.split('/').pop() || 'index'); return out; });
  for (const need of ['digits.webp', 'alice.txt', /^index-.*js$/, /^teacher-.*js$/, /woff2$/]) console.log(kept.some((k) => (need instanceof RegExp ? need.test(k) : k.startsWith(need))) ? 'kept   ' : 'MISSING', String(need));
  console.log(await p.evaluate(() => [...document.styleSheets].every((q) => !q.href)) ? 'inside ' : 'OUTSIDE', 'the styles');
  await c.setOffline(true);
  await p.goto(base + '?diag=999#101770', { timeout: 20000 });
  await p.reload();
  await p.waitForFunction(() => window.ui && ui.live && ui.ready && ui.book && !ui.moving, null, { timeout: 40000 });
  await p.evaluate(() => story.press());
  await p.waitForTimeout(6000);
  await p.evaluate(() => story.let());
  await p.waitForTimeout(500);
  const [right, seen] = await p.evaluate(() => [ui.right[4], ui.seen[4]]);
  const ok = right > 70;
  console.log(`${ok ? 'PASS' : 'FAIL'} offline: ${right} of 100 right after ${seen} pictures`);
  await b.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('FAIL', String(e).slice(0, 300)); process.exit(1); });
