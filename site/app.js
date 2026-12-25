// The page reads top to bottom without this file. This adds focus mode.
// Opening a principle fades everything around it, and its URL can be shared.
// Click outside it or press Escape to close it. The arrow keys move along.
const root = document.documentElement
const main = document.querySelector('main')
const outline = document.querySelector('.outline')
const sheets = [...document.querySelectorAll('article')]
const title = document.title
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const name = (sheet) => sheet.querySelector('h3 a')
let current

sheets.forEach((sheet, i) => {
  const nav = document.createElement('nav')
  nav.setAttribute('aria-label', 'More principles')
  const link = (to, rel, text) => to && nav.append(Object.assign(document.createElement('a'), { href: '#' + to.id, rel, textContent: text(name(to).textContent) }))
  link(sheets[i - 1], 'prev', (t) => '\u2039 ' + t)
  link(sheets[i + 1], 'next', (t) => t + ' \u203a')
  sheet.append(nav)
  name(sheet).setAttribute('aria-expanded', 'false')
})
root.classList.add('js')

// The contents start open where there is room beside the text, unless you closed them last time.
const pane = outline.firstElementChild
const entries = [...outline.querySelectorAll('a')]
const wide = matchMedia('(min-width: 78rem)')
const saved = (value) => {
  try {
    if (value) localStorage.setItem('contents', value)
    return localStorage.getItem('contents')
  } catch {} // Storage can be blocked. The contents then just start open.
}
const fold = () => (pane.open = wide.matches && saved() !== 'closed')
wide.addEventListener('change', fold)
fold()
pane.querySelector('summary').addEventListener('click', () => {
  if (wide.matches) saved(pane.open ? 'closed' : 'open')
})
function locate() {
  const here = current
    ? entries.find((a) => a.hash === '#' + current.id)
    : entries.findLast((a) => document.getElementById(a.hash.slice(1)).getBoundingClientRect().top < innerHeight / 3)
  if (here?.hasAttribute('aria-current')) return
  for (const a of entries) a === here ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')
  if (!here || !wide.matches || !pane.open) return
  const { top, bottom } = here.getBoundingClientRect()
  if (top < 0 || bottom > innerHeight) outline.scrollTop += top - innerHeight / 2
}
addEventListener('scroll', locate, { passive: true })

// Copy the Markdown version. If the browser refuses, open it so you can copy it yourself.
const copy = document.querySelector('.send button')
copy.hidden = false
copy.addEventListener('click', async () => {
  try {
    const response = await fetch('principles.md')
    if (!response.ok) throw new Error(String(response.status))
    await navigator.clipboard.writeText(await response.text())
    copy.ariaLabel = copy.title = 'Copied'
  } catch {
    location.href = 'principles.md'
  }
})

// The link goes to the instructions on GitHub if dialogs aren't available.
const install = document.querySelector('.install')
const dialog = document.getElementById('install')
if (dialog?.showModal) {
  const command = dialog.querySelector('.command code')
  const button = dialog.querySelector('.command button')
  const fallback = dialog.querySelector('[role="status"]')
  install.setAttribute('aria-haspopup', 'dialog')
  install.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    button.textContent = 'Copy'
    fallback.hidden = true
    dialog.showModal()
  })
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command.textContent)
      button.textContent = 'Copied'
      fallback.hidden = true
    } catch {
      getSelection().selectAllChildren(command)
      fallback.hidden = false
    }
  })
}

function route(moved) {
  const id = location.hash.slice(1)
  const from = current
  // An old link can point at an id inside the row that replaced it.
  const open = document.getElementById(id)?.closest('article') ?? undefined
  const change = () => {
    const before = from && name(from).getBoundingClientRect().top
    from?.classList.remove('open')
    open?.classList.add('open')
    root.classList.toggle('focus', !!open)
    for (const s of sheets) name(s).setAttribute('aria-expanded', String(s === open))
    for (const el of main.children) el.inert = !!open && el !== open && el !== outline
    document.title = open ? name(open).textContent + ' · ' + title : title
    if (open) open.scrollIntoView({ block: open.offsetHeight < innerHeight * 0.9 ? 'center' : 'start' })
    else if (id) document.getElementById(id)?.scrollIntoView()
    // Closing leaves the title where it was, so you keep your place.
    else if (from) scrollBy(0, name(from).getBoundingClientRect().top - before)
    locate()
    if (moved && (open ?? from)) name(open ?? from).focus({ preventScroll: true })
  }
  current = open
  if (!moved || (!open && !from) || calm.matches || !document.startViewTransition) return change()
  for (const s of sheets) s.style.viewTransitionName = ''
  const sheet = open ?? from
  sheet.style.viewTransitionName = 'sheet'
  const done = () => (sheet.style.viewTransitionName = '')
  const move = document.startViewTransition(change)
  move.ready.catch(() => {}) // A quick second press skips the first transition.
  move.finished.then(done, done)
}
function go(hash) {
  if (hash !== (location.hash || '#'))
    history.pushState(null, '', hash === '#' ? location.pathname + location.search : hash)
  route(true)
}
history.scrollRestoration = 'manual'
addEventListener('popstate', () => route(true))

// A drag that starts inside the sheet and ends outside is a selection, so note where each press began.
const outside = (e) => current && !e.target.closest?.('.open, .outline a, .outline summary')
let pressed = false
addEventListener('pointerdown', (e) => (pressed = outside(e)))
addEventListener('click', (e) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const a = e.target.closest('a[href^="#"]')
  if (a) {
    e.preventDefault()
    go(current && a === name(current) ? '#' : a.getAttribute('href'))
  } else if (pressed && outside(e)) go('#')
  else if (!current && e.target.closest('article > p') && !e.target.closest('a') && getSelection().isCollapsed) go('#' + e.target.closest('article').id)
})
addEventListener('keydown', (e) => {
  if (!current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  if (e.key === 'Escape') return go('#')
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
  const next = step && sheets[sheets.indexOf(current) + step]
  if (next) go('#' + next.id)
})
route(false)
