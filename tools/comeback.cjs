// Somebody who has been here before comes back just after a new version went out. Do they get it, and is the page left alone under the hands of those who were quicker?
//   node tools/comeback.cjs <folder of the version before> <folder of the new one> [chromium|firefox|webkit]      (PLAYWRIGHT=<folder with node_modules> to borrow another project's)
const { createRequire } = require('node:module');
const pw = createRequire((process.env.PLAYWRIGHT || __dirname) + '/')('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const [before, now, engine = 'chromium'] = process.argv.slice(2);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
let root = before;
const missed = [];
const server = http.createServer((q, a) => {
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/neural-nudge/, '');
  if (!p || p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) {
    missed.push(p);
    a.writeHead(404);
    return a.end();
  }
  a.writeHead(200, { 'content-type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'max-age=0' }); // whoever comes back a day later has nothing fresh in the browser's own store
  fs.createReadStream(file).pipe(a);
});
let bad = 0;
const check = (what, ok, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? `  (${more})` : ''}`); };
const version = (p) => p.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => /index-/.test(s))?.split('/').pop());
const kept = (p) => p.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100)); return !!navigator.serviceWorker.controller; });

(async () => {
  setTimeout(() => { console.log('took too long'); process.exit(2); }, 150_000);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/neural-nudge/`;
  const b = await pw[engine].launch(engine === 'chromium' ? { args: (process.env.GPU_ARGS || '--headless=new --no-sandbox').split(' ') } : {});
  for (const quick of [false, true]) {
    const who = quick ? 'quick' : 'calm';
    root = before;
    const c = await b.newContext({ viewport: { width: 1000, height: 640 } });
    let p = await c.newPage();
    await p.goto(base);
    check(`${who}: the worker has the page on the first visit`, await kept(p));
    const old = await version(p);
    await p.waitForTimeout(1000);
    await p.close();

    root = now;
    p = await c.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    let loads = 0;
    p.on('load', () => loads++);
    await p.goto(base);
    if (quick) {
      await p.mouse.click(420, 600);
      const has = await version(p); // Firefox is quicker than these hands: the new version is there before the first touch
      const seen = loads;
      await p.evaluate(() => navigator.serviceWorker.addEventListener('controllerchange', () => (window.__over = true)));
      const over = has !== old || (await p.waitForFunction(() => window.__over, null, { timeout: 25_000 }).then(() => true, () => false));
      await p.waitForTimeout(500);
      check('quick: the new version is there and leaves the page alone', over && loads === seen && (await version(p)) === has, has === old ? 'the old one stays' : 'it was quicker than the hands');
      await p.close();
      p = await c.newPage();
      await p.goto(base);
      const next = await version(p);
      check('quick: the next visit has the new version', next !== old, `${old} -> ${next}`);
    } else {
      await p.waitForFunction((o) => ![...document.scripts].some((s) => s.src.endsWith(o)), old, { timeout: 25_000 }).catch(() => {});
      const next = await version(p);
      check('calm: gets the new version by itself', next !== old, `${old} -> ${next}, ${loads} loads`);
    }
    check(`${who}: no error`, !errors.length, errors.join(' | '));
    await c.close();
  }
  if (missed.length) console.log('not found:', missed.join(', '));
  await b.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', String(e).slice(0, 300)); process.exit(1); });
