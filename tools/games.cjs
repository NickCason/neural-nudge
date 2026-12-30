// Plays the three games the way a visitor would, and looks whether the table is afterwards what it was before.
//   node tools/games.cjs <address> [chromium|firefox|webkit] [wide|phone]      (PLAYWRIGHT=<folder with node_modules> to borrow another project's)
const { createRequire } = require('node:module')
const pw = createRequire((process.env.PLAYWRIGHT || __dirname) + '/')('playwright')
const [url = 'http://127.0.0.1:5378/neural-nudge/', engine = 'chromium', kind = 'wide'] = process.argv.slice(2)
const phone = kind === 'phone'
let ok = 0
const bad = []
const check = (what, yes, more = '') => { yes ? ok++ : bad.push(what); console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${more ? ` (${more})` : ''}`) }
setTimeout(() => { console.log('took too long'); process.exit(2) }, 560000)

;(async () => {
  const launch = engine === 'chromium' ? { args: (process.env.GPU_ARGS || '--headless=new --no-sandbox --mute-audio').split(' ') } : {}
  const b = await pw[engine].launch(launch)
  const page = await (await b.newContext(phone ? { viewport: { width: 430, height: 740 }, deviceScaleFactor: engine === 'firefox' ? 1 : 2, hasTouch: engine !== 'firefox' } : { viewport: { width: 1440, height: 860 } })).newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  const S = (f, a) => page.evaluate(f, a)
  const until = (f, a) => page.waitForFunction(f, a, { timeout: 60000 })
  const at = (x, y, z) => S(([x, y, z]) => story.at(x, y, z), [x, y, z])
  const pad = async (cx, cy) => { const [x, z, h] = await S(() => story.padAt); return at(x + (cx / 14 - 1) * h, 0, z + (cy / 14 - 1) * h) }
  const plate = async (j) => at(...(await S((j) => [...story.reader.board.plates.subarray(j * 12, j * 12 + 3)], j)))
  const line = () => page.locator('.line').innerText()
  const head = async () => (await page.locator('h1').innerText()).replace(/\s+/g, ' ').trim()
  const tap = async (p) => { await page.mouse.move(...p); await page.mouse.down(); await page.waitForTimeout(50); await page.mouse.up(); await page.waitForTimeout(120) }
  const drag = async (p, q, steps = 14) => { await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(...q, { steps }); await page.mouse.up(); await page.waitForTimeout(150) }
  const print = (net) => S((net) => { let h = 7; for (const l of (net === 'ten' ? story.reader.ten : net === 'deep' ? story.reader.deep : story.writer.net).layers) for (const v of l.dials) h = Math.imul(h ^ Math.round(v * 1e7), 16777619) >>> 0; return h }, net)
  const ready = async (hash) => { await page.goto('about:blank'); await page.goto(url + '?diag=999' + hash); await until(() => window.ui && window.play && ui.live && ui.ready && ui.book && !ui.moving); await page.waitForTimeout(500) }
  const chip = page.locator('.game').first()
  const begin = async (name) => { await chip.click(); await until((n) => play.on === n && !play.warming, name); await until(() => !ui.flying); await page.waitForTimeout(500) }
  const stop = async () => { await chip.click(); await until(() => !play.on && !ui.flying); await page.waitForTimeout(500) }

  // your own sign
  /** A heart or a cross, never twice the same: strokes from -1 to 1 on the pad. */
  let dice = 7
  const r = () => ((dice = (dice * 16807) % 2147483647) / 2147483647 - 0.5) * 2
  const SHAPES = { heart: [[[0, 0.72], [-0.62, 0.08], [-0.7, -0.36], [-0.38, -0.62], [0, -0.24], [0.38, -0.62], [0.7, -0.36], [0.62, 0.08], [0, 0.72]]], cross: [[[-0.55, -0.55], [0.55, 0.55]], [[0.55, -0.55], [-0.55, 0.55]]] }
  const draw = async (shape, rest = 1700) => {
    const [x, z, h] = await S(() => story.padAt)
    const [a, w] = [r() * 0.09, 0.8 * (1 + r() * 0.08)]
    for (const s of SHAPES[shape]) {
      const q = []
      for (const [u, v] of s) { const [m, n] = [(u + r() * 0.04) * w, (v + r() * 0.04) * 0.8]; q.push(await at(x + h * (m * Math.cos(a) - n * Math.sin(a)), 0, z + h * (m * Math.sin(a) + n * Math.cos(a)))) }
      await page.mouse.move(...q[0]); await page.mouse.down()
      for (const p of q.slice(1)) await page.mouse.move(...p, { steps: 6 })
      await page.mouse.up()
    }
    await page.waitForTimeout(rest)
  }
  const lever = async (name, ms) => { const g = await page.getByRole('button', { name: new RegExp(`^${name}: `) }).boundingBox(); await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await until(() => !play.sign.hold); await page.waitForTimeout(700) }
  const sign = () => S(() => ({ yours: play.sign.marks.filter((m) => m.light > 0.5).length, others: play.sign.taken, says: play.sign.verdict, light: +play.sign.light.toFixed(2) }))
  await ready('#785')
  const plain = await S(() => { let h = 7; for (const v of story.reader.plate.layers[0].dials) h = Math.imul(h ^ Math.round(v * 1e7), 16777619) >>> 0; return h })
  check('the single plate has an invitation too', /Play: your own sign/.test(await chip.innerText()))
  await begin('sign')
  await draw('heart')
  check('a drawing is the first of five', /^1 of 5 drawings/.test(await head()), await head())
  await draw('cross')
  await page.locator('.mark').nth(1).click()
  await page.waitForTimeout(200)
  check('a drawing that went wrong can be taken away', (await S(() => play.sign.marks.length)) === 1)
  for (let n = 0; n < 4; n++) await draw('heart')
  check('five drawings, then it is taught', (await S(() => play.sign.phase)) === 'teach' && /^785 dials/.test(await head()), await line())
  await lever('Yours', 2500)
  const seen1 = await sign()
  check('a few nudges, and it knows all five', seen1.yours === 5, JSON.stringify(seen1))
  await draw('cross')
  const cross1 = await sign()
  check('but it sees them everywhere: others light it too', seen1.others >= 5 && cross1.light > 0.3, `${seen1.others} of 100 others; a cross: ${cross1.light}`)
  await lever('Others', 4500)
  const seen2 = await sign()
  check('with nothing but others it forgets', seen2.yours < 5 && seen2.others <= seen1.others, JSON.stringify(seen2))
  for (let n = 0; n < 4; n++) { await lever('Yours', 1700); if (n < 3) await lever('Others', 1700) }
  const seen3 = await sign()
  check('in turns it learns both', seen3.yours === 5 && seen3.others <= 3 && (await S(() => play.best.sign)) === 1, JSON.stringify(seen3))
  await draw('heart')
  const mine = await sign()
  await draw('cross')
  const cross2 = await sign()
  check('a sixth heart is known, a cross is not', mine.says === 'yes' && cross2.says === 'no', `${mine.light} and ${cross2.light}`)
  await page.getByRole('button', { name: 'Hand it on' }).click()
  await page.waitForTimeout(400)
  check('whoever gets it sees neither the drawings nor the sign on the lamp', (await page.locator('.mark img').count()) === 0 && (await S(() => story.reader.board.lamps[(128 + 3) * 8 + 5])) === -1)
  await draw('cross')
  await draw('heart')
  check('they get in when they have read the dials', await S(() => play.sign.tries === 2 && play.sign.inAt === 2), await line())
  await page.getByRole('button', { name: 'Take it back' }).click()
  await page.waitForTimeout(200)
  check('and it can be taken back', (await page.locator('.mark img').count()) === 5)
  await stop()
  check('the plate of the walk is the one it was', (await S(() => { let h = 7; for (const v of story.reader.plate.layers[0].dials) h = Math.imul(h ^ Math.round(v * 1e7), 16777619) >>> 0; return h })) === plain && (await S(() => story.reader.board.lamps[(128 + 3) * 8 + 5])) === 3 && /^785 dials/.test(await head()), await head())

  // two dots
  await ready('#7850')
  check('the walk invites to play', /Play: two dots/.test(await chip.innerText()))
  await begin('dots')
  check('ten plates that know nothing learn first', await S(() => ui.seen[3] >= 4000), `${await S(() => ui.right[3])} of 100 after ${await S(() => ui.seen[3])}`)
  const ten = await print('ten')
  await tap(await pad(24, 24))
  check('a tap is a dot', /^1 dot for a 4/.test(await head()), await head())
  await drag(await pad(24, 24), await pad(21, 5))
  await page.waitForTimeout(700)
  const moved = await S(() => ({ n: play.dots.parts.length, sum: play.dots.parts.reduce((a, v) => a + v, play.dots.own), light: play.dots.light, real: Math.max(0, Math.min(1, story.reader.ten.sums[0][4])) }))
  check('a dot can be dragged, and the sum on the screen is the sum of the lamp', moved.n === 1 && Math.abs(Math.max(0, Math.min(1, moved.sum)) - moved.light) < 1e-4 && Math.abs(moved.light - moved.real) < 1e-3, JSON.stringify(moved))
  await drag(await pad(21, 5), await pad(-6, 5))
  check('pulled off the pad, it is gone', /^0 dots/.test(await head()), await head())
  const way = await S(() => games.dots.way)
  // dragged there, as a hand would do it: over the pad until the lamp is bright
  for (const [x, y] of way) { const from = await pad(14, y > 14 ? 3 : 25); await drag(from, await pad(x, y), 18) }
  check('dots in the right places say 4', await S(() => play.dots.solved && ui.says === 4), `${await head()}; ${await line()}`)
  check('and it is remembered', (await S(() => play.best.dots[4])) === way.length)
  await page.getByRole('button', { name: /^Now an? / }).click()
  await page.waitForTimeout(300)
  check('another digit is next', (await S(() => play.dots.target)) === 7 && /^0 dots for a 7/.test(await head()), await head())
  await page.getByRole('button', { name: 'Show me' }).click()
  await until(() => play.dots.solved)
  check('the page can show how; that does not count', (await S(() => play.dots.shown && play.best.dots[7] === 0)) && (await page.getByRole('button', { name: 'Now you' }).count()) === 1, await line())
  const eight = await S(() => [...story.reader.board.lamps.subarray(136 * 8, 136 * 8 + 3)])
  await tap(await at(...eight))
  check('a touched lamp is the next digit', (await S(() => play.dots.target)) === 8)
  await stop()
  check('the walk goes on where it was', /^7,850 dials/.test(await head()) && (await S(() => !ui.mine && story.reader.board.plates[9] === 1)) && (await print('ten')) === ten, await head())

  // pull the lamps
  await page.locator('nav button').nth(4).click()
  await until(() => ui.at === 4 && !ui.moving)
  await page.waitForTimeout(400)
  await begin('pull')
  const deep = await S(() => { window.own = story.game.own; window.before = { seen: ui.seen[4], right: ui.right[4] }; return before })
  const was = await S(() => { let h = 7; for (const l of own.layers) for (const v of l.dials) h = Math.imul(h ^ Math.round(v * 1e7), 16777619) >>> 0; return h })
  await tap(await plate(40))
  check('a tap pulls one lamp', /^100,975 dials/.test(await head()) && (await S(() => play.pull.left)) === 127, await head())
  await drag(await plate(16), await plate(31), 9)
  check('a quick wipe leaves none out', (await S(() => play.pull.left)) === 111, `${await S(() => play.pull.left)} left`)
  await page.getByRole('button', { name: 'Pull ten blindly' }).click()
  await page.getByRole('button', { name: 'Pull ten blindly' }).click()
  await page.waitForTimeout(400)
  const some = await S(() => ({ left: play.pull.left, right: play.pull.right }))
  check('37 lamps are gone, and it still reads', some.left === 91 && some.right >= 84, JSON.stringify(some))
  // on until it gets thin, one by one
  // (now and then a single blind pull is one too many: then once more from the start)
  const again = await S(() => { let n = 0; for (; n < 9; n++) { while (play.pull.right > 85 && play.pull.left > 24 && !play.pull.over) games.pull.blind(1); if (!play.pull.over) break; games.pull.again() } return n })
  if (again) { console.log(`     one pull too many ${again} times`); await page.waitForTimeout(1700) }
  const thin = await S(() => ({ left: play.pull.left, right: play.pull.right }))
  const box = async () => { const g = await page.locator('.nudge').boundingBox(); return `${Math.round(g.x)},${Math.round(g.y)}` }
  const place = await box()
  const g = await page.locator('.nudge').boundingBox()
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); await page.waitForTimeout(500)
  const healed = await S(() => ({ right: play.pull.right, taught: ui.seen[4] - before.seen, dead: [...story.game.p.gone].every((x, j) => !x || story.reader.deep.layers[0].dials.subarray(j * 785, (j + 1) * 785).every((v) => v === 0)) }))
  check('Nudge teaches the others, and what was pulled stays out', healed.taught > 500 && (healed.right >= thin.right + 2 || healed.right >= 90) && healed.dead, `${JSON.stringify(thin)} -> ${JSON.stringify(healed)}`)
  check('the Nudge button never moves', (await box()) === place)
  // two hands: one holds Nudge, the other goes on pulling
  const both = await S(async () => { story.press(); for (let n = 0; n < 14; n++) { games.pull.blind(1); await new Promise((r) => setTimeout(r, 70)) } const t = ui.seen[4]; await new Promise((r) => setTimeout(r, 400)); const more = ui.seen[4] - t; story.let(); await new Promise((r) => setTimeout(r, 400)); const { gone } = story.game.p; return { left: play.pull.left, more, dead: [...gone].every((x, j) => !x || story.reader.deep.layers[0].dials.subarray(j * 785, (j + 1) * 785).every((v) => v === 0)), gone: gone.reduce((a, v) => a + v, 0) } })
  check('with two hands: pulled while it is taught, and still out', both.dead && both.gone === 128 - both.left && (both.more > 100 || (await S(() => play.pull.over))), JSON.stringify(both))
  for (let n = 0; n < 12 && !(await S(() => play.pull.over)); n++) { await page.getByRole('button', { name: 'Pull ten blindly' }).click(); await page.waitForTimeout(60) }
  const end = await S(() => ({ ...play.pull, best: play.best.pull }))
  check('below 80 of 100 it is over, and the best is the one before', end.over && end.right < 80 && end.best === end.last && end.left === end.last - 1, `${await line()}`)
  await page.getByRole('button', { name: 'All 128 again' }).click()
  await page.waitForTimeout(1600)
  check('all of them come back', await S(() => play.pull.left === 128 && !play.pull.over && story.reader.board.plates[9 + 12 * 127] > 0.05), await head())
  await drag(await plate(0), await plate(15), 12)
  await stop()
  const now = await S(() => { let h = 7; for (const l of story.reader.deep.layers) for (const v of l.dials) h = Math.imul(h ^ Math.round(v * 1e7), 16777619) >>> 0; return { h, same: story.reader.deep === own, seen: ui.seen[4], lit: story.reader.board.plates[9] } })
  check('the reader is exactly the one it was', now.h === was && now.same && now.seen === deep.seen && now.lit === 1, JSON.stringify(now))

  // next letter
  await page.locator('nav button').nth(5).click()
  await until(() => ui.at === 5 && !ui.moving)
  await page.waitForTimeout(400)
  const writer = await print('writer')
  const wseen = await S(() => ui.seen[5])
  await begin('letters')
  await until(() => play.letters.phase === 'ask')
  const secret = await S(() => Math.max(...Array.from({ length: 27 }, (_, j) => story.writer.board.lamps[(512 + j) * 8 + 4])))
  check('nobody sees beforehand what it is going to say', secret < 0.02, secret.toFixed(3))
  const answer = () => S(() => 'abcdefghijklmnopqrstuvwxyz '[games.letters.duel.answer])
  for (let n = 0; n < 4; n++) {
    await until(() => play.letters.phase === 'ask')
    const a = await answer()
    const l = n === 2 ? (a === 'q' ? 'x' : 'q') : a
    if (phone || n === 1) await page.locator('.letters button').filter({ hasText: l === ' ' ? 'space' : new RegExp(`^${l}$`) }).click()
    else await page.keyboard.press(l === ' ' ? 'Space' : l)
    await page.waitForTimeout(250)
    if (n === 2) check('a wrong letter shows the right one', (await S(() => play.letters.phase === 'show' && play.letters.you === 2 && play.letters.answer.length === 1)), await page.locator('.tell').innerText())
  }
  // clicked with the mouse, and then the space bar: that is a space, not the clicked key once more
  await until(() => play.letters.phase === 'ask')
  await page.locator('.letters button').filter({ hasText: /^z$/ }).click()
  await until(() => play.letters.phase === 'ask')
  await page.keyboard.press('Space')
  check('the space bar is a space, also after a click', (await S(() => play.letters.yours)) === ' ')
  await page.waitForTimeout(300)
  check('three of four right', (await S((n) => play.letters.you - n, (await S(() => play.letters.yours === play.letters.answer)) ? 1 : 0)) === 3, await head())
  const read = await S(() => play.letters.read)
  await page.waitForTimeout(1500)
  check('it learns while one thinks', (await S(() => play.letters.read)) > read + 500, `${read} -> ${await S(() => play.letters.read)} letters`)
  await S(async () => { while (play.letters.phase !== 'over') { await new Promise((r) => setTimeout(r, 40)); if (play.letters.phase === 'ask') games.letters.guess(games.letters.duel.answer) } })
  await page.waitForTimeout(4200)
  const over = await S(() => ({ you: play.letters.you, it: play.letters.it, own: play.letters.own }))
  check('twenty letters, then it writes on by itself', over.you >= 17 && over.own.length > 20, `${await line()} ... ${over.own}`)
  await stop()
  check('the writer is the one it was', (await print('writer')) === writer && (await S(() => ui.seen[5])) === wseen && (await S(() => !story.writer.secret)), await head())

  // what stays, and leaving in the middle
  await ready('#two-dots')
  await until(() => play.on === 'dots' && !play.warming)
  check('a game has an address of its own, and what was won is still there', (await S(() => play.best.dots[4] > 0 && play.best.pull > 0 && play.best.letters[0] >= 17)) && (await page.locator('nav .won').count()) === 4, `${await page.locator('nav .won').count()} lights`)
  await tap(await pad(10, 10))
  await page.locator('nav button').first().click()
  await until(() => ui.at === 0 && !ui.moving && !ui.flying)
  await page.waitForTimeout(300)
  check('one can walk away from a game at any time', /^1 dial/.test(await head()) && (await S(() => !play.on && !story.game)), await head())
  await ready('#next-letter')
  await until(() => play.on === 'letters' && play.letters.phase === 'ask')
  await page.locator('nav button').last().click()
  await until(() => ui.at === 6 && !ui.moving && !ui.flying)
  await page.waitForTimeout(500)
  check('also straight to the plain', /^175,000,000,000 dials/.test(await head()) && (await S(() => !play.on)), await head())
  check('no graphics errors', (await S(() => story.error)) === 0)
  check('no errors in the page', errors.length === 0, errors.join(' | '))
  console.log(bad.length ? `${bad.length} FAILED of ${ok + bad.length}: ${bad.join('; ')}` : `all ${ok} passed: ${engine}, ${kind}`)
  await b.close()
  process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.log('stopped:', String(e).slice(0, 700)); process.exit(1) })
