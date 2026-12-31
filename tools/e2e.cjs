// Goes through all of it the way a visitor would: drags, strokes, holds and taps, and looks at what the page says.
//   node tools/e2e.cjs <address> [chromium|firefox|webkit] [wide|phone]      (PLAYWRIGHT=<folder with node_modules> to borrow another project's)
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
  await page.goto(url + '?diag=999')
  check('the first words are there at once', /Turn the dial/.test(await page.locator('.line').innerText()))
  await page.waitForFunction(() => window.ui && ui.live && ui.ready && ui.book, null, { timeout: 60000 })
  const S = (f, a) => page.evaluate(f, a)
  const at = (x, y, z) => S(([x, y, z]) => story.at(x, y, z), [x, y, z])
  const line = () => page.locator('.line').innerText()
  const still = () => page.waitForFunction(() => !ui.moving && !ui.flying, null, { timeout: 60000 })
  const drag = async (points, steps = 12) => { const q = []; for (const p of points) q.push(await at(...p)); await page.mouse.move(...q[0]); await page.mouse.down(); for (const s of q.slice(1)) await page.mouse.move(...s, { steps }); await page.mouse.up() }
  const turnTo = async (i, v, from) => { const a = (t) => [i + 0.3 * Math.sin(t * 2.55), 0, -0.3 * Math.cos(t * 2.55)], n = 14; await drag(Array.from({ length: n + 1 }, (_, k) => a(from + ((v - from) * k) / n)), 2) }
  const box = async () => { const g = await page.locator('.nudge').boundingBox(); return `${Math.round(g.x)},${Math.round(g.y)},${Math.round(g.width)}` }
  const moved = []
  const hold = async (ms) => { await page.waitForTimeout(150); const from = await box(); const g = await page.locator('.nudge').boundingBox(); await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(700); if ((await box()) !== from) moved.push(`${await S(() => ui.dials)}: ${from} -> ${await box()}`) }
  const write = async (strokes) => { const [px, pz, h] = await S(() => story.padAt); for (const s of strokes) await drag(s.map(([x, z]) => [px + x * h, 0, pz + z * h]), 8); await page.waitForTimeout(700) }
  const next = async () => { await page.locator('.next').last().click(); await page.waitForTimeout(150); await still(); await page.waitForTimeout(400) }

  // one dial
  await turnTo(0, 0.3, 0)
  check('the dial follows the finger', Math.abs((await S(() => story.reader.hand[0])) - 0.3) < 0.05, String(await S(() => story.reader.hand[0].toFixed(3))))
  await turnTo(0, 0.6, 0.3)
  await page.waitForTimeout(500)
  check('0.80 x 0.60 = 0.48', (await page.locator('.sum').innerText()).replace(/\s+/g, '') === '0.80×0.60=0.48', (await page.locator('.sum').innerText()).replace(/\s+/g, ''))
  check('the page knows that it matches', /multiplication/.test(await line()))
  if (!phone) { const [x, y] = await at(0.3, 0, 0); await page.mouse.move(x, y); const v = await S(() => story.reader.hand[0]); await page.mouse.wheel(0, 100); await page.waitForTimeout(300); const w = await S(() => story.reader.hand[0]); check('the wheel turns it too', Math.abs(w - v + 0.035) < 0.01, `${v.toFixed(3)} -> ${w.toFixed(3)}`) }
  await next()

  // three dials, by hand
  check('3 dials', /^3\s+dials/.test((await page.locator('h1').innerText()).replace(/\s+/g, ' ')))
  await turnTo(1, 0.4, 0)
  await page.locator('.card').nth(1).click()
  await turnTo(2, -1, 0)
  await page.waitForTimeout(400)
  check('two pictures come out right by hand', await S(() => ui.done[1]), JSON.stringify(await S(() => ui.cards.map((v) => +v.toFixed(2)))))
  await page.locator('.again').click()
  await hold(8500)
  check('and by nudging alone', (await S(() => ui.cards[0] > 0.93 && ui.cards[1] < 0.07)), JSON.stringify(await S(() => [ui.cards.map((v) => +v.toFixed(2)), ui.seen[1]])))
  await next()

  // one plate
  await drag([[9, 0, 6], [18, 0, 6], [20, 0, 10], [14, 0, 14], [20, 0, 18], [17, 0, 23], [8, 0, 23]], 10)
  await page.locator('.brush .b').click()
  await drag([[5, 0, 9], [5, 0, 19]], 10); await drag([[8, 0, 9], [8, 0, 12]], 6); await drag([[8, 0, 16], [8, 0, 20]], 6); await drag([[11, 0, 11], [12, 0, 11]], 4); await drag([[10, 0, 18], [13, 0, 19]], 4)
  check('a 3 painted by hand does better than a coin', await S(() => ui.painted && ui.right[2] > 55), `${await S(() => ui.right[2])} of 100`)
  await page.locator('.again').click()
  await hold(3000)
  check('a few nudges, and it knows a 3', await S(() => ui.right[2] >= 75), `${await S(() => ui.right[2])} of 100 after ${await S(() => ui.seen[2])}`)
  await next()

  // ten plates
  await hold(6500)
  check('ten plates learn', await S(() => ui.right[3] >= 72), `${await S(() => ui.right[3])} of 100 after ${await S(() => ui.seen[3])}`)
  await write([[[-0.05, -0.6], [0, 0.6]]])
  check('it reads a 1', (await S(() => ui.says)) === 1, await page.locator('.score').innerText())
  await write([[[-0.4, -0.62], [0.1, -0.7], [0.38, -0.36], [-0.08, -0.04], [0.42, 0.24], [0.2, 0.64], [-0.4, 0.58]]].slice(0, 1))
  await page.waitForTimeout(1500)
  await next()

  // lamps that feed lamps
  await hold(8000)
  check('101,770 dials learn', await S(() => ui.right[4] >= 85), `${await S(() => ui.right[4])} of 100 after ${await S(() => ui.seen[4])}`)
  await write([[[0, -0.62], [-0.4, -0.3], [-0.38, 0.35], [0, 0.62], [0.4, 0.3], [0.38, -0.32], [0.02, -0.62]]])
  check('it reads a 0', (await S(() => ui.says)) === 0, await page.locator('.score').innerText())
  await next()

  // it writes
  check('226,725 dials', /226,725/.test(await page.locator('h1').innerText()))
  const before = await S(() => ui.right[5])
  await hold(9000)
  check('it learns to write', await S(() => ui.right[5] >= 30), `${before} -> ${await S(() => ui.right[5])} of 100 after ${await S(() => ui.seen[5])}`)
  const text = await S(() => ui.text)
  await page.waitForTimeout(1500)
  check('and goes on writing', (await S(() => ui.text)) !== text, JSON.stringify((await S(() => ui.text)).slice(-50)))
  // an iPhone takes a held finger for the wish to select words, unless three things forbid it; no desktop browser shows it, so the guards themselves are checked
  const guards = await S(() => ['.nudge', 'canvas'].map((q) => { const e = document.querySelector(q), s = getComputedStyle(e), t = new Event('touchstart', { bubbles: true, cancelable: true }); e.dispatchEvent(t); return [q, s.userSelect || s.webkitUserSelect, getComputedStyle(document.querySelector('.line')).userSelect || getComputedStyle(document.querySelector('.line')).webkitUserSelect, t.defaultPrevented] }))
  check('a held finger selects no words', guards.every(([, a, b, c]) => a === 'none' && b === 'none' && c), JSON.stringify(guards))
  await next()

  // the plain
  check('175,000,000,000 dials', /175,000,000,000/.test(await page.locator('h1').innerText()))
  await page.waitForTimeout(800)
  await page.mouse.click(phone ? 220 : 900, phone ? 430 : 520)
  await page.waitForTimeout(300)
  await still()
  await page.waitForTimeout(400)
  const spot = await S(() => ui.spot)
  check('down to one dial of them', !!spot && Math.abs(spot.light * spot.dial - spot.out) < 1e-9 && !spot.home, spot && `${spot.light.toFixed(2)} x ${spot.dial.toFixed(2)}`)
  await page.getByRole('button', { name: 'My first dial' }).click()
  await page.waitForTimeout(300)
  await still()
  await page.waitForTimeout(400)
  check('the first dial is where it was left', await S(() => ui.spot && ui.spot.home && Math.abs(ui.spot.dial - story.reader.hand[0]) < 1e-9 && ui.spot.light === 0), await line())
  await page.getByRole('button', { name: 'What engineers call it', exact: true }).click()
  check('the engineers’ words', /gradient descent/.test(await page.locator('dialog').innerText()))
  await page.keyboard.press('Escape')

  // all the way back from down there, and by keyboard
  await page.locator('nav button').first().click()
  await page.waitForFunction(() => ui.at === 0 && !ui.moving && !ui.flying, null, { timeout: 60000 })
  await page.waitForTimeout(300)
  check('back at the first dial', /^1\s+dial/.test((await page.locator('h1').innerText()).replace(/\s+/g, ' ')))
  await page.locator('.grip').first().focus()
  const was = await S(() => story.reader.hand[0])
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(700)
  check('the arrow keys turn it', Math.abs((await S(() => story.reader.hand[0])) - was + 0.01) < 0.002)
  check('the Nudge button never moves under the finger', moved.length === 0, moved.join(' | '))
  check('no graphics errors', (await S(() => story.error)) === 0)

  // somebody who is quicker than the scene
  const early = await page.context().newPage()
  early.on('pageerror', (e) => errors.push('quick: ' + String(e).slice(0, 200)))
  await early.addInitScript(() => { const look = () => { const b = document.querySelectorAll('nav button')[2]; if (!b) return requestAnimationFrame(look); window.__early = !window.ui?.live; b.click() }; addEventListener('DOMContentLoaded', look) })
  await early.goto(url + '?diag=999')
  await early.waitForFunction(() => window.ui && ui.live && !ui.moving && story.s === 2, null, { timeout: 30000 }).catch(() => {})
  const there = await early.evaluate(() => [window.__early, ui.at, story.s, document.querySelector('h1').innerText.replace(/\s+/g, ' ')])
  check('whoever presses before the scene is there gets there all the same', there[0] && there[1] === 2 && there[2] === 2, JSON.stringify(there))
  await early.close()
  check('no errors in the page', errors.length === 0, errors.join(' | '))
  console.log(bad.length ? `${bad.length} FAILED of ${ok + bad.length}: ${bad.join('; ')}` : `all ${ok} passed: ${engine}, ${kind}`)
  await b.close()
  process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.log('stopped:', String(e).slice(0, 600)); process.exit(1) })
