// Open site/ in a browser, use it the way a reader would and report what broke.
//   git archive --output=site/ax.zip HEAD:skills ax   # include the Pages download check
//   node scripts/site-check.mjs [folder for screenshots]
// Needs Playwright with Chromium, which is not a dependency of jibe.
import { createReadStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'

let chromium
try {
  ;({ chromium } = createRequire(import.meta.url)('playwright'))
} catch {
  console.error('Install Playwright first: npm install --no-save playwright && npx playwright install chromium')
  process.exit(2)
}
const site = join(import.meta.dirname, '../site')
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8', '.json': 'application/json', '.zip': 'application/zip' }
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://local').pathname.replace(/^\/ax\/?/, '').replace(/(^|\/)$/, '$1index.html')
  const file = join(site, path)
  if (!existsSync(file)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'text/plain' })
  createReadStream(file).pipe(response)
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const browser = await chromium.launch()

const results = []
const check = (name, ok) => results.push({ name, ok: !!ok })
async function open(options = {}, hash = '') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })
  // Comments come from giscus.app. Leave it out, so that the check works offline.
  await context.route('https://giscus.app/**', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  const page = await context.newPage()
  page.setDefaultTimeout(4000)
  page.on('pageerror', (e) => check('page error: ' + e, false))
  page.on('console', (m) => m.type() === 'error' && check('console error: ' + m.text(), false))
  await page.goto('http://127.0.0.1:' + server.address().port + '/ax/' + hash)
  await page.evaluate(() => document.fonts.ready)
  return page
}
// Wait until nothing moves. A fixed delay is too short on a busy machine.
async function settle(page) {
  const look = () =>
    page.evaluate(() => {
      const still = document.getAnimations().every((a) => a.playState !== 'running')
      const { top, height } = (document.querySelector('.open') ?? document.body).getBoundingClientRect()
      return JSON.stringify([still, location.hash, scrollY, top, height])
    })
  let last
  for (let same = 0, tries = 0; same < 3 && tries < 60; tries++) {
    await page.waitForTimeout(80)
    const now = await look()
    same = now === last && now.startsWith('[true') ? same + 1 : 0
    last = now
  }
}
const opened = (page) => page.evaluate(() => document.querySelector('.open')?.id ?? null)
const shot = (page, name) => shots && page.screenshot({ path: join(shots, name + '.png') })
const top = (page, id) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, id + ' h3')
async function toggle(page, id) {
  await page.click('#' + id + ' h3 a')
  await settle(page)
}

async function mouseAndKeyboard() {
  const page = await open()
  await shot(page, 'home')
  await page.click('#familiarity', { position: { x: 200, y: 60 } })
  await settle(page)
  check('clicking anywhere on a row opens it', (await opened(page)) === 'familiarity')
  const current = await page.evaluate(() => document.querySelector('[aria-current]')?.getAttribute('href'))
  check('the contents show where you are', current === '#familiarity')
  await shot(page, 'open')

  await page.mouse.click(1420, 450)
  await settle(page)
  check('clicking the margin closes it', (await opened(page)) === null)
  await toggle(page, 'familiarity')
  await page.locator('#locality').scrollIntoViewIfNeeded() // An open row can be taller than the window.
  const next = await page.locator('#locality').boundingBox()
  await page.mouse.click(next.x + 200, Math.min(next.y + 40, 880))
  await settle(page)
  check('clicking faded text closes it', (await opened(page)) === null)
  await toggle(page, 'familiarity')
  const text = await page.locator('#familiarity > div > p').first().boundingBox()
  await page.mouse.move(text.x + 10, text.y + 10)
  await page.mouse.down()
  await page.mouse.move(1420, text.y + 60, { steps: 5 })
  await page.mouse.up()
  await settle(page)
  check('selecting text past the edge keeps it open', (await opened(page)) === 'familiarity')
  await page.evaluate(() => getSelection().removeAllRanges())
  await toggle(page, 'familiarity')
  check('its own link closes it', (await opened(page)) === null)

  await page.click('.outline a[href="#handoff"]')
  await settle(page)
  check('a contents link opens its row', (await opened(page)) === 'handoff')
  await page.keyboard.press('ArrowRight')
  await settle(page)
  check('the right arrow goes to the next one', (await opened(page)) === 'persistence')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await settle(page)
  check('two quick left arrows go back two', (await opened(page)) === 'recoverability')
  await page.goBack()
  await settle(page)
  check('the back button works', (await opened(page)) === 'handoff')
  const before = await top(page, '#handoff')
  await page.keyboard.press('Escape')
  await settle(page)
  const moved = Math.abs((await top(page, '#handoff')) - before)
  check('Escape closes it and keeps your place', (await opened(page)) === null && moved < 3)

  await toggle(page, 'handoff')
  await page.click('.outline a[href="#comments"]')
  await settle(page)
  const comments = await page.evaluate(() => document.querySelector('#comments').getBoundingClientRect().top)
  const marked = await page.evaluate(() => document.querySelector('[aria-current]')?.getAttribute('href'))
  check('the comments link closes the open row and leads there', (await opened(page)) === null && comments >= 0 && comments < 300 && marked === '#comments')

  const folded = async () => (await page.locator('.outline details').getAttribute('open')) === null
  for (const want of [true, false]) {
    await page.click('.outline summary')
    await settle(page)
    await page.reload()
    await settle(page)
    check('the contents stay ' + (want ? 'folded' : 'unfolded') + ' after a reload', (await folded()) === want)
  }
  await page.focus('#taste-by-example h3 a')
  await page.keyboard.press('Enter')
  await settle(page)
  check('Enter opens a row', (await opened(page)) === 'taste-by-example')
  check('Tab skips the faded parts', await page.evaluate(() => document.querySelector('header').inert))
}

async function widths() {
  for (const width of [1248, 1247, 900, 641, 640, 360]) {
    const page = await open({ viewport: { width, height: 800 } }, '#taste-by-example')
    const extra = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    const whileOpen = await extra()
    await page.keyboard.press('Escape')
    await settle(page)
    check('nothing scrolls sideways at ' + width + 'px', whileOpen <= 0 && (await extra()) <= 0)
    await page.context().close()
  }
}

async function phone() {
  const page = await open({ viewport: { width: 375, height: 780 }, isMobile: true, hasTouch: true })
  await shot(page, 'phone')
  await page.locator('#defaults').tap()
  await page.locator('#defaults.open').waitFor()
  await settle(page)
  check('a tap opens a row', (await opened(page)) === 'defaults')
  await shot(page, 'phone-open')
  await page.touchscreen.tap(180, 12)
  await settle(page)
  check('a tap outside closes it', (await opened(page)) === null)
}

async function contents() {
  // The list grows with every principle. It has to fit, or scroll by itself.
  const page = await open({ viewport: { width: 1440, height: 620 } })
  const last = page.locator('.outline a').last()
  await last.scrollIntoViewIfNeeded()
  const box = await last.boundingBox()
  check('the end of the contents is reachable on a short screen', box.y >= 0 && box.y + box.height <= 620)
  await page.setViewportSize({ width: 1440, height: 480 })
  await last.scrollIntoViewIfNeeded()
  const scrolled = await last.boundingBox()
  check('the contents scroll when they cannot fit', scrolled.y >= 0 && scrolled.y + scrolled.height <= 480)
  await page.setViewportSize({ width: 1440, height: 900 })
  const spare = await page.evaluate(() => {
    const list = document.querySelector('.outline')
    return list.clientHeight - list.scrollHeight
  })
  check('the contents fit on a screen 900px high', spare >= 0)
}

async function otherPages() {
  for (const name of ['evidence.html', 'jibe.html', 'ask.html', 'collection/', 'stories.html', 'reading.html', 'makers.html', 'stories/epistemic-independence.html', 'stories/independent-verification.html', 'stories/recoverability.html'])
    for (const width of [1440, 360]) {
      const page = await open({ viewport: { width, height: 900 } }, name)
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      check(name + ' does not scroll sideways at ' + width + 'px', extra <= 0)
      if (shots) await page.screenshot({ path: join(shots, name.replace(/\.html$|\/$/, '').replace('/', '-') + '-' + width + '.png'), fullPage: true })
      await page.context().close()
    }
  const stories = await open({}, 'collection/#recoverability')
  await stories.locator('#recoverability .st').first().waitFor()
  check('a link to a topic in the collection opens its stories', (await stories.locator('#recoverability .st').count()) > 5)
  const labels = await stories.locator('[data-rows="principle"] summary b').allTextContents()
  check('the collection has all fifteen principles in order', labels.join(' ') === 'A1 A2 A3 B1 B2 B3 C1 C2 C3 D1 D2 D3 E1 E2 E3')
  const shown = () => stories.locator('#recoverability .st').count()
  const before = await shown()
  await stories.click('[data-only="version"]')
  const after = await shown()
  check('a filter in the collection narrows the stories', after > 0 && after < before)
  await stories.click('[data-k="contradicts"]')
  check('a filter in the collection hides the rows with nothing to show', !(await stories.locator('#recoverability').isVisible()) && (await stories.locator('#authority').isVisible()))
  const code = await open({}, 'collection/#C3')
  await code.locator('#earlier-independent-verification .st').first().waitFor()
  check('a link with an old code opens the stories it was for', true)
  for (const [alias, id] of [['epistemic-independence', 'independent-verification'], ['toolmaking', 'persistence'], ['locality-of-uncertainty', 'locality-of-change']]) {
    const linked = await open({}, '#' + alias)
    check('the old link to ' + alias + ' opens ' + id, (await opened(linked)) === id)
  }
  const page = await open({}, '#decision-context')
  await settle(page)
  const heading = await page.locator('#deciding-whats-right').boundingBox()
  check('a link to a dropped principle leads to its section', (await opened(page)) === null && heading.y >= 0 && heading.y < 300)
}

async function copying() {
  const page = await open({ permissions: ['clipboard-read', 'clipboard-write'] })
  await page.click('.send button')
  await page.waitForFunction(() => document.querySelector('.send button').ariaLabel === 'Copied')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check('the button copies the Markdown version', copied === readFileSync(join(site, 'principles.md'), 'utf8'))

  const link = page.locator('.install')
  await link.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Install the AX skill' })
  await dialog.waitFor()
  await shot(page, 'install')
  const archive = join(site, 'ax.zip')
  if (existsSync(archive)) {
    const pending = page.waitForEvent('download')
    await dialog.locator('[download]').click()
    const zip = await pending
    check('the ZIP link downloads the packaged skill', zip.suggestedFilename() === 'ax.zip' && readFileSync(await zip.path()).equals(readFileSync(archive)))
  }
  const command = 'npx skills add diwank-memstore/ax --skill ax'
  await dialog.getByRole('button', { name: 'Copy' }).click()
  await dialog.getByText('Copied', { exact: true }).waitFor()
  check('install copies just the command', (await page.evaluate(() => navigator.clipboard.readText())) === command)
  await page.keyboard.press('Escape')
  check('Escape returns to the install link', await link.evaluate((el) => !document.querySelector('dialog').open && document.activeElement === el))
  await link.click()
  await page.mouse.click(10, 10)
  check('clicking the margin closes the dialog', !(await dialog.isVisible()))

  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await link.click()
  await shot(page, 'install-phone')
  check('the command fits on a small phone', await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await dialog.getByRole('button', { name: 'Copy' }).click()
  check('if copying fails, the command is selected', (await page.evaluate(() => getSelection().toString())) === command)
  await dialog.getByRole('button', { name: 'Close' }).click()
  check('Close dismisses the install dialog', !(await dialog.isVisible()))
}

async function commenting() {
  const by = (login, html) => ({ by: login, url: 'https://github.com/diwank-memstore/ax/discussions/19', html })
  const quoted = '<blockquote>\n<p dir="auto">an agreement for desktop search may leave mobile\nsearch undecided</p>\n</blockquote>\n'
  const comments = [
    { on: 'authority', ...by('reader-a', quoted + '<p>Would a <code>note</code> do?</p><img src="x" onerror="document.title=1"><a href="javascript:alert(1)">link</a>'), replies: [by('reader-b', '<p>Yes.</p>')] },
    { on: 'authority', ...by('reader-c', quoted + '<p>Same question.</p>'), replies: [] },
    { ...by('reader-d', '<blockquote><p>We have designed tools for programmers</p></blockquote><p>True.</p>'), replies: [] },
    { on: 'authority', ...by('reader-e', '<blockquote><p>words that this page no longer has</p></blockquote><p>Old.</p>'), replies: [] },
  ]
  const start = async (options, list = comments) => {
    const page = await open({ permissions: ['clipboard-read', 'clipboard-write'], ...options })
    await page.route('**/passages.json', (route) => route.fulfill({ json: { 'Principles of Agent Experience': list } }))
    await page.goto(page.url().replace(/#.*/, '') + '?comments#authority')
    await settle(page)
    return page
  }
  const page = await start()
  const count = page.locator('#authority .remark-count')
  await count.waitFor()
  check('comments on the same passage share one number', (await page.locator('.remark-count').count()) === 2 && (await count.textContent()) === '3')
  const numbers = await page.evaluate(() => [...document.querySelectorAll('.passages')].map((el) => (el.closest('a')?.hash ?? el.parentElement.id) + el.dataset.n).join(' '))
  check('the title and the contents say how many passages have comments', numbers === '#authority1 #authority1')
  check('the numbers leave the title alone', (await page.title()).startsWith('Explicit Decision Boundaries ·'))
  await count.click()
  const card = page.locator('#authority .remarks')
  check('the number opens the comments and keeps the principle open', (await card.locator('.remark').count()) === 3 && (await opened(page)) === 'authority')
  check('comments keep simple formatting and nothing that runs', (await card.locator('code').count()) === 1 && (await card.locator('img, [href^="javascript"], [onerror]').count()) === 0)
  await shot(page, 'remarks')
  await page.keyboard.press('Escape')
  check('Escape closes the comments first', !(await card.isVisible()) && (await opened(page)) === 'authority')

  const text = await page.locator('#authority > div > p').first().boundingBox()
  await page.mouse.move(text.x + 40, text.y + 12)
  await page.mouse.down()
  await page.mouse.move(text.x + 420, text.y + 12, { steps: 5 })
  await page.mouse.up()
  const button = page.locator('.remark-add')
  await button.waitFor()
  await shot(page, 'select')
  await button.click()
  await settle(page)
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check('Comment copies whole words and where they are from', /^> agent working [^\n]*\w\n\n<!-- on #authority -->\n\n$/.test(copied))
  const place = await page.locator('#comments').boundingBox()
  check('Comment leads to the box and says what to do', place.y >= 0 && place.y < 300 && (await page.getByText('Your selection is copied').isVisible()))
  await shot(page, 'paste')

  const phone = await start({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, colorScheme: 'dark' })
  await phone.locator('#authority .remark-count').tap()
  await phone.locator('#authority .remarks').waitFor()
  await shot(phone, 'remarks-phone')
  check('comments fit on a phone', await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await phone.keyboard.press('Escape')

  // An iPhone can take over a long press without a pointerup, and it clears the selection before a tap's click arrives.
  // Chromium does neither, so send those events by hand.
  const touch = (selector, type) => phone.dispatchEvent(selector, type, { bubbles: true, pointerType: 'touch' })
  await touch('#authority > div > p', 'pointerdown')
  await phone.evaluate(() => getSelection().selectAllChildren(document.querySelector('#authority > div > p')))
  const bottom = phone.locator('.remark-add')
  await bottom.waitFor()
  await phone.waitForTimeout(300) // Long enough to scroll or hide, if it were going to.
  const spot = await bottom.boundingBox()
  check('on a phone, Comment stays at the bottom of the screen', spot.y > 660 && spot.y + spot.height <= 780)
  await shot(phone, 'select-phone')
  // Scroll the end of the selection behind the button.
  await phone.evaluate(() => scrollBy(0, document.querySelector('#authority > div > p').getBoundingClientRect().bottom - innerHeight + 20))
  await phone.waitForTimeout(600)
  const moved = await bottom.boundingBox()
  check('on a phone, Comment moves to the top when the selection is behind it', moved.y < 96)
  await touch('.remark-add', 'pointerdown')
  await phone.evaluate(() => getSelection().removeAllRanges())
  await phone.waitForTimeout(400)
  await touch('.remark-add', 'pointerup')
  check('Comment is still there when the tap has cleared the selection', await bottom.isVisible())
  await bottom.click()
  await settle(phone)
  check('a tap on Comment copies the passage', (await phone.evaluate(() => navigator.clipboard.readText())).startsWith('> An agent working'))
  check('and then Comment goes away', !(await bottom.isVisible()))

  const rows = await open()
  await rows.locator('#defaults > p').first().scrollIntoViewIfNeeded()
  const row = await rows.locator('#defaults > p').first().boundingBox()
  await rows.mouse.move(row.x + 20, row.y + 12)
  await rows.mouse.down()
  await rows.mouse.move(row.x + 300, row.y + 12, { steps: 5 })
  await rows.mouse.up()
  await rows.locator('.remark-add').waitFor()
  check('you can select text in a closed row', (await opened(rows)) === null)
  await rows.evaluate(() => getSelection().removeAllRanges())
  await rows.mouse.click(row.x + 20, row.y + 12)
  await settle(rows)
  check('clicking that text opens the row', (await opened(rows)) === 'defaults')
}

async function otherSettings() {
  const dark = await open({ colorScheme: 'dark' }, '#taste-by-example')
  await settle(dark)
  await shot(dark, 'dark')
  const plain = await open({ javaScriptEnabled: false })
  check('without JavaScript the install link opens the README', (await plain.locator('.install').getAttribute('href')) === 'https://github.com/diwank-memstore/ax#install-the-principles')
  const all = await plain.locator('article').count()
  const shown = await plain.locator('article > div >> visible=true').count()
  check('all ' + all + ' principles are readable without JavaScript', all > 0 && shown === all)
  await shot(plain, 'no-javascript')
}

try {
  await Promise.all([mouseAndKeyboard(), widths(), phone(), contents(), otherPages(), copying(), commenting(), otherSettings()])
} catch (e) {
  check(String(e).slice(0, 400), false)
}
await browser.close()
server.close()
for (const { name, ok } of results) console.log((ok ? 'ok    ' : 'FAIL  ') + name)
process.exitCode = results.every((r) => r.ok) ? 0 : 1
