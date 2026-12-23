// The page reads top to bottom without this file. This adds focus mode.
// Opening a principle hides everything else, and its URL can be shared.
// The left and right arrows move between principles. Escape closes one.
const main = document.querySelector('main')
const sheets = [...document.querySelectorAll('article')]
const title = document.title
const calm = matchMedia('(prefers-reduced-motion: reduce)')
let current

const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text })
sheets.forEach((sheet, i) => {
  sheet.querySelector('h3').tabIndex = -1
  const nav = document.createElement('nav')
  nav.setAttribute('aria-label', 'Principles')
  const next = sheets[i + 1]
  if (next) nav.append(link('#' + next.id, 'Next: ' + next.querySelector('h3').textContent))
  nav.append(link('#', 'All sixteen'))
  sheet.append(nav)
})
document.documentElement.classList.add('js')

// The outline stays open where there is room beside the text, and shows where you are.
const outline = document.querySelector('.outline')
const entries = [...outline.querySelectorAll('a')]
const wide = matchMedia('(min-width: 78rem)')
const fold = () => (outline.firstElementChild.open = wide.matches)
wide.addEventListener('change', fold)
fold()
function locate() {
  const line = innerHeight / 3
  const here = current
    ? entries.find((a) => a.hash === '#' + current.id)
    : entries.findLast((a) => document.getElementById(a.hash.slice(1)).getBoundingClientRect().top < line)
  for (const a of entries) a === here ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')
}
addEventListener('scroll', locate, { passive: true })

function route(moved) {
  const id = location.hash.slice(1)
  const from = current
  const open = sheets.find((s) => s.id === id)
  const change = () => {
    from?.classList.remove('open')
    open?.classList.add('open')
    main.classList.toggle('one', !!open)
    document.title = open ? open.querySelector('h3').textContent + ' · ' + title : title
    if (open) scrollTo(0, 0)
    // Closing a principle returns you to its place in the list.
    else if (id) document.getElementById(id)?.scrollIntoView()
    else if (from) from.scrollIntoView({ block: 'center' })
    locate()
    if (moved) (open ?? from)?.querySelector('h3').focus({ preventScroll: true })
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
addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  go(a.getAttribute('href'))
})
addEventListener('keydown', (e) => {
  if (!current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  if (e.key === 'Escape') return go('#')
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
  const next = step && sheets[sheets.indexOf(current) + step]
  if (next) go('#' + next.id)
})
route(false)
