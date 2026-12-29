// How well can the words on the picture be read? Photographs the page with its words hidden, looks at what lies behind each of
// them, and works out the contrast to the lightest tenth of it.
//   node tools/contrast.mjs <address>      (PLAYWRIGHT=<folder with node_modules> to borrow another project's; GPU_ARGS for the card)
import { createRequire } from 'node:module'
const { chromium } = createRequire((process.env.PLAYWRIGHT || import.meta.dirname) + '/')('playwright')
const base = process.argv[2] || 'http://127.0.0.1:5378/neural-nudge/'
const b = await chromium.launch({ args: (process.env.GPU_ARGS || '--headless=new --no-sandbox').split(' ') })
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
let worst = 99, under = 0, n = 0
for (const [w, h, dpr] of process.env.SIZE ? [process.env.SIZE.split('x').map(Number)] : [[2560, 1080, 1], [1440, 860, 1], [1133, 744, 1], [844, 390, 2], [430, 740, 2], [375, 600, 2], [744, 1050, 1]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage()
  await p.goto(base + '?diag=999'); await p.waitForFunction(() => window.ui && ui.live && ui.ready && ui.book, null, { timeout: 60000 })
  const measure = async (name) => {
    const words = await p.evaluate(() => [...document.querySelectorAll('h1, h1 b, .line, .taken b, .taken span, .mark, .page > span > span, .page b, .page .show, .own, .own span, .own b, .tell, .letters button, .game, .score b, .score span, .sum .t span, .sum .more, .sum b, .sum > i, .next, .nudge, .again, .brush button, .what, .strip b, nav span, .tools button')].filter((e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && +s.opacity > 0.5 && !e.closest('.unseen') && s.clipPath === 'none' }).flatMap((e) => {
      const s = getComputedStyle(e), big = parseFloat(s.fontSize) * (+s.fontWeight >= 700 ? 1.286 : 1) >= 24, own = getComputedStyle(e).backgroundColor
      const solid = /rgb\((?!0, 0, 0, 0)/.test(own) && !/rgba/.test(own)
      return [...e.childNodes].filter((t) => t.nodeType === 3 && t.data.trim()).flatMap((t) => { const g = document.createRange(); g.selectNodeContents(t); return [...g.getClientRects()] }).map((r) => ({ k: e.className || e.tagName, x: r.x, y: r.y, w: r.width, h: r.height, c: s.color, big, solid, t: e.textContent.trim().slice(0, 28) }))
    }).filter((r) => !r.solid && r.w > 2 && r.h > 2 && r.x >= 0 && r.y >= 0 && r.y + r.h <= innerHeight && r.x + r.w <= innerWidth))
    const style = await p.addStyleTag({ content: 'main, main *{color:transparent!important;text-shadow:none!important} main svg{opacity:0!important} .page i{box-shadow:none!important} .its::after{display:none!important}' })
    const png = (await p.screenshot()).toString('base64'); await style.evaluate((e) => e.remove())
    const got = await p.evaluate(async ([png, words, dpr]) => { const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return words.map((r) => [...x.getImageData(r.x * dpr, r.y * dpr, Math.max(1, r.w * dpr), Math.max(1, r.h * dpr)).data]) }, [png, words, dpr])
    words.forEach((r, k) => {
      const d = got[k], L = []; for (let i = 0; i < d.length; i += 4) L.push(lum(d[i], d[i + 1], d[i + 2])); L.sort((a, b) => a - b)
      const [cr, cg, cb] = r.c.match(/[\d.]+/g).map(Number), ink = lum(cr, cg, cb), dark = ink < L[L.length >> 1], bg = L[Math.floor((L.length - 1) * (dark ? 0.1 : 0.9))]
      const v = (Math.max(ink, bg) + 0.05) / (Math.min(ink, bg) + 0.05), need = r.big ? 3 : 4.5; n++; worst = Math.min(worst, v)
      if (v < need) { under++; console.log(`${w}x${h} ${name}: ${v.toFixed(1)} (needs ${need})  ${r.k}  "${r.t}"`) }
    })
  }
  for (const [d, press] of [[1, 0], [3, 1600], [785, 1800], [7850, 2500], [101770, 5000], [226725, 5000], [175000000000, 0]]) {
    await p.evaluate((x) => { location.hash = '#' + x }, d); await p.waitForTimeout(200); await p.waitForFunction(() => !ui.moving, null, { timeout: 40000 }); await p.waitForTimeout(500)
    if (d === 1) { await p.evaluate(() => story.turn(0, 0.6)); await p.waitForTimeout(900) }
    if (press) { await p.evaluate(() => story.press()); await p.waitForTimeout(press); await p.evaluate(() => story.let()); await p.waitForTimeout(600) }
    if (d === 7850 || d === 101770) { await p.evaluate(() => story.sample(8)); await p.waitForTimeout(700) }
    await measure(String(d))
  }
  for (const [name, d] of [['sign', 785], ['dots', 7850], ['pull', 101770], ['letters', 226725]]) {
    await p.evaluate((x) => { location.hash = '#' + x }, d); await p.waitForTimeout(200); await p.waitForFunction(() => !ui.moving, null, { timeout: 40000 }); await p.waitForTimeout(400)
    await p.locator('.game').first().click(); await p.waitForFunction(() => play.on && !play.warming && !ui.flying && (play.on !== 'letters' || play.letters.phase === 'ask'), null, { timeout: 40000 }); await p.waitForTimeout(600)
    if (name === 'sign') { await measure('a sign to be drawn'); await p.evaluate(async () => { games.sign.borrow(23); for (const w of ['yours', 'others', 'yours', 'others', 'yours']) { games.sign.hold(w); await new Promise((r) => setTimeout(r, 1500)); games.sign.release(); await new Promise((r) => setTimeout(r, 700)) } games.sign.tap(1) }); await p.waitForTimeout(500) }
    if (name === 'dots') { await p.evaluate(() => { games.dots.put(); games.dots.push(5, 4); games.dots.put(); games.dots.push(-6, -5) }); await p.waitForTimeout(400) }
    if (name === 'pull') { await p.evaluate(() => games.pull.blind(20)); await p.waitForTimeout(900) }
    await measure('playing ' + name)
    if (name === 'letters') { await p.evaluate(() => games.letters.guess(4)); await p.waitForTimeout(400); await measure('a letter guessed'); await p.evaluate(async () => { while (play.letters.phase !== 'over') { await new Promise((r) => setTimeout(r, 40)); if (play.letters.phase === 'ask') games.letters.guess(games.letters.duel.answer) } }); await p.waitForTimeout(5000); await measure('it writes on') }
    await p.locator('.game').first().click(); await p.waitForFunction(() => !play.on && !ui.flying, null, { timeout: 20000 })
  }
  await p.evaluate(() => { location.hash = '#175000000000' }); await p.waitForTimeout(200); await p.waitForFunction(() => ui.at === 6 && !ui.moving && !ui.flying, null, { timeout: 40000 }); await p.waitForTimeout(400)
  for (const [x, y] of [[0.6, 0.62], [0.4, 0.55]]) { await p.evaluate(([x, y]) => story.visit(innerWidth * x, innerHeight * y), [x, y]); await p.waitForTimeout(300); await p.waitForFunction(() => !ui.flying, null, { timeout: 40000 }); await p.waitForTimeout(300); await measure('down at a dial'); await p.evaluate(() => story.surface()); await p.waitForTimeout(300); await p.waitForFunction(() => !ui.flying, null, { timeout: 40000 }) }
  await p.evaluate(() => story.home()); await p.waitForTimeout(300); await p.waitForFunction(() => !ui.flying, null, { timeout: 40000 }); await p.waitForTimeout(300); await measure('home'); await p.close()
}
console.log(`${n} pieces of text; lowest contrast ${worst.toFixed(1)}; ${under} below what they need`)
await b.close(); process.exit(under ? 1 : 0)
