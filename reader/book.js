'use strict'
const book = JSON.parse(document.querySelector('#data').textContent)
const { root, sources, counts } = book
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const json = (x) => esc(JSON.stringify(x))
const href = (s) => '#' + encodeURIComponent(s.id)
const labels = { pass: 'Passed', fail: 'Failed', unknown: 'Unknown', idle: 'Not run' }
const status = (states) => ['fail', 'unknown', 'idle', 'pass'].find((s) => states.some((c) => c.status === s))
const badge = (state) => (state ? '<span class="status ' + state + '">' + labels[state] + '</span>' : '')
const plural = (n, label, more = label + 's') => n + ' ' + (n === 1 ? label : more)
const flatten = (n) => [n, ...n.children.flatMap(flatten)]
const own = (n) => n.blocks.flatMap((b) => b.checks || [])
const nodes = flatten(root)
const letter = (i) =>
  i >= 26 ? letter(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)) : String.fromCharCode(65 + i)
function index(n, num = '') {
  n.number = num
  n.children.forEach((c, i) => index(c, num ? num + '.' + (i + 1) : letter(i)))
}
index(root)
const traces = []
const icon = (name) =>
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
  {
    changes: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2',
    book: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
    map: 'M3 3h6v5H3zM14 10h7v4h-7zM14 18h7v4h-7zM6 8v12h8M6 12h8',
    preferences: 'M3 6h9m4 0h5M3 18h4m4 0h10M14 3v6M9 15v6',
    back: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    replay: 'M3 5v6h6M3 11a9 9 0 1 1 2 7',
    pause: 'M8 5v14M16 5v14',
    menu: 'M3 6h18M3 12h18M3 18h18',
  }[name] +
  '"/></svg>'
function trace(b) {
  const n = traces.push(b) - 1
  return (
    '<figure data-trace="' +
    n +
    '">' +
    (b.frames
      ? '<div class="player"><div class="grid" role="img"></div>' +
        '<div class="steps"><button type="button" data-action="back" aria-label="Previous step">' +
        icon('back') +
        '</button><output></output>' +
        '<button type="button" data-action="next" aria-label="Next step">' +
        icon('next') +
        '</button></div></div>'
      : '') +
    '<figcaption>' +
    b.html +
    (b.frames ? '<button type="button" data-action="replay">' + icon('replay') + 'Replay</button>' : '') +
    '</figcaption></figure>'
  )
}
const tiers = ['what', 'why', 'how']
const names = { what: 'Behavior', why: 'Rationale', how: 'Implementation' }
const cap = (t) => names[t] || t
const has = (s, t) =>
  t === 'what' || s.blocks.some((b) => b.tier === t) || Boolean(t === 'how' && s.bindings?.length)
const isProblem = (c) => ['fail', 'unknown'].includes(c.status)
const docPath = location.pathname + '.' + root.id
const optionsKey = 'jibe.reading.' + docPath
let settings = {}
try {
  settings = JSON.parse(localStorage.getItem(optionsKey)) || {}
} catch {}
function disclosure(kind, title, body, state) {
  if (!body) return ''
  return `<details class="disclosure ${kind}" data-pref="${kind}" ${settings[kind] || ['fail', 'unknown'].includes(state) ? 'open' : ''}><summary>${title}${state && state !== 'pass' ? badge(state) : ''}</summary><div class="details-body">${body}</div></details>`
}
function sourceBlock(ref) {
  const label = esc(ref.id) + (ref.line ? ' · line ' + ref.line : '')
  return `<div class="excerpt"><small>${label}</small>${ref.code ? '<pre class="ts"><code>' + esc(ref.code) + '</code></pre>' : ''}</div>`
}
function tests(b) {
  const rows = b.checks
    .map(
      (c) =>
        `<li>${badge(c.status)}<div>${esc(c.name)}${c.location ? '<small>' + esc(c.location) + '</small>' : ''}</div></li>`,
    )
    .join('')
  return `<div class="evidence"><small>${esc(b.file)}</small><ul>${rows}</ul></div>`
}
function observation(b) {
  const [c] = b.checks
  return `<div class="observation"><small>${esc(b.start)} → ${esc(b.step)} ${badge(c.status)}</small>
   <pre class="ts"><code>Inputs     ${json(b.inputs)}
Expected   ${json(b.expect)}${c.got === undefined ? '' : '\nObserved   ' + esc(c.got)}</code></pre></div>`
}
function decisionTable(b, s) {
  const cs = b.checks,
    first = cs[0]?.call
  if (!first) return ''
  const same =
    cs.every((c) => c.call.id === first.id && c.call.args.length === first.args.length) &&
    first.args.length <= 4
  const params = s.bindings?.find((r) => r.id === first.id)?.params || []
  const heads = same
    ? first.args.map((_, i) => {
        const name = params[i] || 'Input ' + (i + 1)
        return name[0].toUpperCase() + name.slice(1)
      })
    : ['Call']
  const display = (v) => (typeof v === 'string' && v.trim().length ? v : JSON.stringify(v))
  const expected = (v) => {
    try {
      return esc(display(JSON.parse(v)))
    } catch {
      return esc(v)
    }
  }
  const rows = cs
    .map((c, i) => {
      const e = c.entry
      const cells = same ? c.call.args.map((x) => esc(display(x))) : [esc(e.expr)]
      const extra = `<div class="record"><b>${esc(e.rule)}</b>${e.why ? '<p>' + esc(e.why) + '</p>' : ''}<pre class="ts"><code>${esc(e.expr)}\nExpected   ${esc(e.want)}${c.got !== undefined ? '\nObserved   ' + esc(c.got) : ''}${e.reject !== undefined ? '\nRejected   ' + esc(e.reject) : ''}</code></pre><small>${[e.by, e.source, e.on].map(esc).join(' · ')} · ${badge(c.status)}</small></div>`
      return `<tr>${cells.map((x) => '<td>' + x + '</td>').join('')}<td><b>${expected(e.want)}</b>${c.status !== 'pass' ? badge(c.status) : ''}</td><td><button class="inspect" type="button" aria-label="Details for ${esc(e.rule)}" aria-expanded="${isProblem(c)}">${isProblem(c) ? '−' : '+'}</button></td></tr><tr class="case-info" ${isProblem(c) ? '' : 'hidden'}><td colspan="${heads.length + 2}">${extra}</td></tr>`
    })
    .join('')
  const index = sources.findIndex((src) => src.file === b.file)
  return `<div class="table-scroll"><table><thead><tr>${heads.map((h) => '<th>' + esc(h) + '</th>').join('')}<th>Expected</th><th aria-label="Details"></th></tr></thead><tbody>${rows}</tbody></table></div><div class="rule-label">${same ? '<code>' + esc(first.id) + '</code>' : ''}<a href="#source/${index}">${esc(b.file)}</a></div>`
}
function render(b) {
  if (b.kind === 'trace') return trace(b)
  if (b.kind === 'question') return '<aside class="question"><b>Open question</b>' + b.html + '</aside>'
  if (b.kind === 'excerpt')
    return '<div class="excerpt"><small>' + esc(b.file) + '</small>' + b.html + '</div>'
  if (b.kind === 'tests') return tests(b)
  return b.html || ''
}
function section(s, depth = 0) {
  const name = esc(s.title),
    tag = 'h' + Math.min(depth + 1, 6),
    n = s.number ? '<span class="number">' + s.number + '</span>' : ''
  const decisions = s.blocks.filter((b) => b.kind === 'decisions')
  const main = s.blocks
    .filter((b) => b.tier === 'what' && b.kind !== 'decisions')
    .map(render)
    .join('')
  const why = s.blocks
    .filter((b) => b.tier === 'why')
    .map(render)
    .join('')
  const how = s.blocks.filter((b) => b.tier === 'how')
  const traces = s.blocks.filter((b) => b.kind === 'trace')
  const cases = decisions.flatMap((b) => b.checks)
  const checks = [...how, ...traces].flatMap((b) => b.checks || [])
  const technical =
    how
      .filter((b) => b.kind !== 'tests')
      .map(render)
      .join('') +
    (s.bindings || []).map(sourceBlock).join('') +
    traces.map(observation).join('') +
    how
      .filter((b) => b.kind === 'tests')
      .map(tests)
      .join('')
  const title = checks.length
    ? how.some((b) => b.kind !== 'tests') || s.bindings?.length
      ? 'Code and checks'
      : 'Checks'
    : how.some((b) => b.kind === 'how')
      ? 'Implementation'
      : 'Code'
  const onlyTable = depth > 1 && cases.length && !main
  const button = `<button class="more" type="button" aria-label="Options for ${name}" aria-expanded="false" aria-haspopup="true">•••</button>`
  const heading = `<div class="heading"><${tag}>${n}${name}</${tag}>${button}</div>`
  const alert = own(s).filter(isProblem)
  const warning = alert.length
    ? '<p class="attention">' + alert.map((c) => badge(c.status) + ' ' + esc(c.name)).join('<br>') + '</p>'
    : ''
  const table = disclosure(
    'decisions',
    onlyTable ? n + name : plural(cases.length, 'decision'),
    decisions.map((b) => decisionTable(b, s)).join(''),
    status(cases),
  )
  const textOnly = main + disclosure('why', 'Why', why)
  const details = disclosure('how', title, technical, status(checks))
  const content = onlyTable
    ? `<div class="heading compact">${table}${button}</div>${warning}${textOnly}`
    : heading + warning + textOnly + table
  const children = s.children.map((c) => section(c, depth + 1)).join('')
  return `<section id="${s.id}" class="part depth-${depth}"><div class="passage" data-id="${s.id}">${content}<a class="notice" href="#changes" hidden></a>${details}</div>${children}</section>`
}
function tree(s) {
  const branch = s.children.length > 0
  const group = flatten(s)
  const checks = group.flatMap(own)
  const issues = group.flatMap((n) => n.blocks).filter((b) => b.kind === 'question').length
  const state = status(checks)
  const tags = [checks.length && plural(checks.length, 'check'), issues && plural(issues, 'open question')]
    .filter(Boolean)
    .join(' · ')
  const title = (s.number ? '<span class="label">' + s.number + '</span>' : '') + esc(s.title)
  const link = `<a href="${href(s)}">${title}</a>`
  const count = tags && `<span class="count">${tags}</span>`
  const note = `<small class="marker" hidden data-section="${s.id}"></small>`
  const alert = state === 'pass' ? '' : badge(state)
  const row = `<span class="map-row"><span>${link}${note}</span>${count}${alert}</span>`
  if (!branch) return `<li>${row}</li>`
  const open = s === root || checks.some(isProblem)
  return `<li><details ${open ? 'open' : ''}><summary>${row}</summary><ul>${s.children.map(tree).join('')}</ul></details></li>`
}
function sidebar() {
  return (
    '<aside id="rail"><nav aria-label="Contents"><a class="home" href="#book">' +
    esc(root.title) +
    '</a>' +
    root.children
      .map(
        (c) =>
          '<div class="group"><a href="' +
          href(c) +
          '"><span>' +
          c.number +
          '</span>' +
          esc(c.title) +
          '</a>' +
          c.children.map((d) => '<a href="' + href(d) + '">' + esc(d.title) + '</a>').join('') +
          '</div>',
      )
      .join('') +
    '</nav></aside>'
  )
}
const total = nodes.flatMap(own)
const countKind = (k) =>
  nodes
    .flatMap((n) => n.blocks)
    .filter((b) => b.kind === k)
    .flatMap((b) => b.checks || []).length
const report = ['tests', 'decisions', 'trace']
  .map((k, i) => (countKind(k) ? plural(countKind(k), ['test', 'decision', 'trace'][i]) : ''))
  .filter(Boolean)
  .join(' · ')
const checkText = total.length
  ? counts.pass === total.length
    ? plural(total.length, 'check') + ' passed'
    : Object.entries(counts)
        .filter(([, x]) => x)
        .map(([k, x]) => x + ' ' + labels[k].toLowerCase())
        .join(' · ')
  : 'No checks'
const tabs = ['Book', 'Map', 'Changes']
  .map((title) => '<a href="#' + title.toLowerCase() + '">' + icon(title.toLowerCase()) + title + '</a>')
  .join('')
document.getElementById('reader').innerHTML =
  '<header><div class="bar"><a class="brand" href="#book" aria-label="Book home"><b>jibe</b> <span>/</span> Spec</a><button class="mobile" aria-label="Contents" aria-expanded="false">' +
  icon('menu') +
  '</button>' +
  '<nav aria-label="Views">' +
  tabs +
  '</nav><div class="right">' +
  (total.some((c) => c.status !== 'pass')
    ? '<a class="check-link ' + status(total) + '" href="#map">' + esc(checkText) + '</a>'
    : '') +
  '<details class="prefs"><summary aria-label="Reading preferences">' +
  icon('preferences') +
  '<span>Reading</span></summary><div class="prefs-panel"></div></details></div></div></header>' +
  '<div class="page">' +
  sidebar() +
  '<main><div id="book">' +
  section(root) +
  '</div>' +
  '<div id="map" hidden><div class="map-head"><h1>Map</h1><button type="button" class="fold" hidden></button></div><p>' +
  esc([report, checkText].filter(Boolean).join(' · ')) +
  '</p>' +
  '<ul class="tree">' +
  tree(root) +
  '</ul></div>' +
  '<div id="changes" hidden></div><div id="source" hidden><h1>Source</h1><div class="files">' +
  sources.map((s, i) => '<a href="#source/' + i + '">' + esc(s.file) + '</a>').join('') +
  '<button type="button" id="copy">Copy</button></div><pre tabindex="0"><code></code></pre></div>' +
  '<footer><a href="#book">Back to the book ↑</a><span>' +
  (total.length ? (book.run ? 'Checks ran at build time' : 'Checks were not run') : '') +
  '</span></footer></main></div>'

const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s))
const branches = $$('#map details')
if (branches.length) {
  const fold = $('#map .fold')
  fold.hidden = false
  const expanded = () => branches.every((d) => d.open)
  const label = () => {
    fold.textContent = expanded() ? 'Collapse all' : 'Expand all'
  }
  for (const branch of branches) branch.addEventListener('toggle', label)
  fold.onclick = () => {
    const close = expanded()
    for (const branch of branches) branch.open = !close
    label()
  }
  label()
}

function player(el) {
  const { frames, columns } = traces[el.dataset.trace]
  if (!frames) return
  const grid = $('.grid', el),
    replay = $('[data-action="replay"]', el)
  const values = [
    ...new Set(
      frames
        .flat()
        .filter((v) => v != null)
        .map(String),
    ),
  ]
  grid.style.setProperty('--cols', String(columns))
  const end = frames.length - 1
  let step = end,
    timer
  function stop() {
    clearInterval(timer)
    timer = undefined
    replay.innerHTML = icon('replay') + (step === end ? 'Replay' : 'Play')
  }
  function draw(i) {
    step = Math.max(0, Math.min(i, end))
    grid.innerHTML = frames[step]
      .map(
        (v, j) =>
          '<span data-tone="' +
          (values.indexOf(String(v)) % 4) +
          '" class="' +
          (v == null ? 'vacant' : 'filled') +
          (j % columns ? ' col' : '') +
          (j >= columns ? ' row' : '') +
          '">' +
          esc(v ?? j + 1) +
          '</span>',
      )
      .join('')
    grid.setAttribute('aria-label', frames[step].map((v, j) => j + 1 + ' ' + (v ?? 'empty')).join(', '))
    $('output', el).textContent = step + ' / ' + end
    $('[data-action="back"]', el).disabled = step === 0
    $('[data-action="next"]', el).disabled = step === end
    if (step === end || !timer) stop()
  }
  $('[data-action="back"]', el).onclick = () => {
    stop()
    draw(step - 1)
  }
  $('[data-action="next"]', el).onclick = () => {
    stop()
    draw(step + 1)
  }
  replay.onclick = () => {
    if (timer) return stop()
    if (step === end) draw(0)
    replay.innerHTML = icon('pause') + 'Pause'
    timer = setInterval(() => draw(step + 1), 800)
  }
  draw(step)
}
$$('[data-trace]').forEach(player)
const menu = $('.mobile')
function showMenu(show) {
  menu.setAttribute('aria-expanded', String(show))
  $('#rail').classList.toggle('show', show)
}
menu.onclick = () => showMenu(!$('#rail').classList.contains('show'))
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') showMenu(false)
})
const humanDate = (at) =>
  new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const changes = $('#changes')
const key = 'jibe.drafts.' + location.pathname + '.' + root.id
const find = (id) => nodes.find((n) => n.id === id)
const tierLink = (id, t) => '#' + encodeURIComponent(id) + '/' + t
const cell = (id, t) => id + '/' + t
let drafts = [],
  persisted = true
try {
  const saved = JSON.parse(localStorage.getItem(key) || '[]')
  if (Array.isArray(saved))
    drafts = saved.filter(
      (p) => p && typeof p.note === 'string' && tiers.includes(p.tier) && typeof p.id === 'string',
    )
} catch {
  persisted = false
}
function saveDrafts() {
  try {
    localStorage.setItem(key, JSON.stringify(drafts))
    persisted = true
  } catch {
    persisted = false
  }
  update()
}
function impact(id, tier) {
  const s = find(id)
  if (!s) return []
  const start = tiers.indexOf(tier)
  return flatten(s).flatMap((n) =>
    tiers
      .slice(start + (n === s ? 1 : 0))
      .filter((t) => has(n, t))
      .map((t) => ({ id: n.id, tier: t })),
  )
}
function impactList(id, tier) {
  const affected = impact(id, tier)
  if (!affected.length) return '<p>No lower tiers to review.</p>'
  return (
    '<ul>' +
    [...new Set(affected.map((q) => q.id))]
      .map(
        (k) =>
          '<li>' +
          esc(find(k).title) +
          ' · ' +
          affected
            .filter((q) => q.id === k)
            .map((q) => cap(q.tier))
            .join(', ') +
          '</li>',
      )
      .join('') +
    '</ul>'
  )
}
function summary(s, marks) {
  return tiers
    .filter((t) => marks.has(cell(s.id, t)))
    .map((t) => cap(t))
    .join(', ')
}
const available = [
  ['why', 'Explanations'],
  ['decisions', 'Decision tables'],
  ['how', 'Code and checks'],
].filter(([k]) => $('.disclosure.' + k))
const prefs = $('.prefs')
$('.prefs-panel').innerHTML =
  (available.length ? '<b>Open throughout the book</b>' : '') +
  available
    .map(
      ([k, label]) =>
        `<label><input type="checkbox" data-setting="${k}" ${settings[k] ? 'checked' : ''}>${label}</label>`,
    )
    .join('') +
  '<a href="#source">View MDX source</a>'
for (const input of $$('[data-setting]'))
  input.onchange = () => {
    const k = input.dataset.setting
    settings[k] = input.checked
    try {
      localStorage.setItem(optionsKey, JSON.stringify(settings))
    } catch {}
    for (const el of $$('.disclosure.' + k)) el.open = input.checked
  }
for (const btn of $$('.inspect'))
  btn.onclick = () => {
    const row = btn.closest('tr').nextElementSibling
    row.hidden = !row.hidden
    btn.setAttribute('aria-expanded', String(!row.hidden))
    btn.textContent = row.hidden ? '+' : '−'
  }
const more = document.createElement('div')
more.className = 'flyout'
more.hidden = true
document.body.append(more)
let target
function closeMenu() {
  more.hidden = true
  target?.setAttribute('aria-expanded', 'false')
  target = null
}
for (const b of $$('.more'))
  b.onclick = () => {
    const was = target === b
    closeMenu()
    if (was) return
    target = b
    const passage = b.closest('.passage'),
      s = find(passage.dataset.id)
    const file = s.blocks.find((block) => block.kind === 'decisions')?.file
    const idx = Math.max(
      0,
      sources.findIndex((src) => src.file === file),
    )
    more.innerHTML = `<button type="button" class="propose">Propose change</button><a href="${href(s)}">Link to section</a><a href="#source/${idx}">View source</a><a href="#changes/${encodeURIComponent(s.id)}">View history</a>`
    more.hidden = false
    target.setAttribute('aria-expanded', 'true')
    const r = b.getBoundingClientRect()
    more.style.left =
      Math.max(8, Math.min(innerWidth - more.offsetWidth - 10, r.right - more.offsetWidth)) + 'px'
    more.style.top =
      (r.bottom + more.offsetHeight + 10 < innerHeight ? r.bottom : Math.max(8, r.top - more.offsetHeight)) +
      'px'
    $('.propose', more).onclick = () => {
      closeMenu()
      b.focus({ preventScroll: true })
      propose(s.id, 'what')
    }
    $('.propose', more).focus({ preventScroll: true })
  }
document.addEventListener('click', (e) => {
  if (!e.target.closest('.more,.flyout') || e.target.closest('.flyout a')) closeMenu()
  if (!prefs.contains(e.target) || e.target.closest('a')) prefs.open = false
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    target?.focus({ preventScroll: true })
    closeMenu()
    prefs.open = false
  }
})
window.addEventListener('scroll', closeMenu, { passive: true })
window.addEventListener('resize', closeMenu)
const modal = document.createElement('dialog')
modal.setAttribute('aria-labelledby', 'proposal')
modal.innerHTML = `<form><h2 id="proposal">Propose a change</h2><p class="target"></p>
<label>Change to <select aria-label="Change to"></select></label>
<label>What should change, and why?<textarea rows="4" maxlength="4000" required></textarea></label>
<label class="wording"><input type="checkbox"> Wording only</label>
<div class="consequences"></div><small>Drafts stay in this browser. Saving a draft leaves the published book and code unchanged.</small>
<div class="actions"><button type="button" class="cancel">Cancel</button><button class="primary">Save draft</button></div></form>`
document.body.append(modal)
$('.cancel', modal).onclick = () => modal.close()
function propose(id, tier, editing) {
  const s = find(id),
    area = $('textarea', modal),
    select = $('select', modal),
    word = $('input', modal)
  $('.target', modal).textContent = s.title
  select.innerHTML = tiers
    .filter((t) => has(s, t) || editing?.tier === t)
    .map((t) => `<option value="${t}">${cap(t)}</option>`)
    .join('')
  select.value = tier
  select.disabled = Boolean(editing)
  let old
  const refresh = () =>
    ($('.consequences', modal).innerHTML = word.checked
      ? 'No change to meaning.'
      : '<strong>Review if accepted</strong>' + impactList(id, select.value))
  select.onchange = () => {
    old = editing || drafts.find((p) => p.id === id && p.tier === select.value)
    if (old || !area.value.trim()) area.value = old?.note || ''
    word.checked = Boolean(old?.wording)
    refresh()
  }
  area.value = ''
  word.onchange = refresh
  select.onchange()
  $('form', modal).onsubmit = (e) => {
    e.preventDefault()
    if (!area.value.trim()) return area.focus()
    drafts = drafts.filter((d) => d !== old)
    drafts.unshift({
      id,
      title: s.title,
      tier: select.value,
      note: area.value.trim(),
      wording: word.checked,
      at: new Date().toISOString(),
      base: book.revision,
    })
    modal.close()
    saveDrafts()
  }
  modal.showModal()
  area.focus()
}
changes.innerHTML =
  '<h1>Changes</h1><div id="drafts"></div><div class="hist"><h2>Build history</h2><p>Each entry compares two saved builds. Links open the current text.</p><div class="filter">' +
  '<select aria-label="Section"><option value="">All sections</option>' +
  nodes.map((n) => '<option value="' + n.id + '">' + esc(n.title) + '</option>').join('') +
  '</select>' +
  '<select aria-label="Tier"><option value="">All parts</option>' +
  tiers.map((t) => '<option value="' + t + '">' + cap(t) + '</option>').join('') +
  '</select></div><div id="entries"></div></div>'
function reviewScope(matches) {
  const affected = new Map()
  for (const c of matches) {
    if (!tiers.includes(c.tier)) continue
    for (const item of impact(c.id, c.tier)) affected.set(cell(item.id, item.tier), item)
  }
  if (!affected.size) return ''
  const ids = [...new Set([...affected.values()].map((a) => a.id))]
  return (
    '<details class="followup"><summary>' +
    plural(affected.size, 'part') +
    ' to review in the current book</summary>' +
    '<p>These parts depend on the selected changes. Check whether they still fit.</p>' +
    ids
      .map(
        (id) =>
          '<div class="delta"><span>' +
          esc(find(id).title) +
          '</span><div>' +
          tiers
            .filter((t) => affected.has(cell(id, t)))
            .map((t) => '<a href="' + tierLink(id, t) + '">' + cap(t) + '</a>')
            .join(' · ') +
          '</div></div>',
      )
      .join('') +
    '</details>'
  )
}
const types = {
  text: 'Text',
  rule: 'Rule',
  code: 'Code',
  check: 'Test',
  result: 'Result',
  links: 'Reference',
}
const meaningKey = 'jibe.meaning.' + docPath
let meaning = {}
try {
  meaning = JSON.parse(localStorage.getItem(meaningKey)) || {}
} catch {}
function classification(e, c) {
  return e.at + '|' + cell(c.id, c.tier)
}
function showHistory() {
  const [where, layer, type] = $$('.filter select').map((b) => b.value)
  $('#entries').innerHTML =
    book.history
      .slice()
      .reverse()
      .map((entry, idx) => {
        const matches = entry.changes.filter(
          (c) =>
            (!where || c.id === where) && (!layer || c.tier === layer) && (!type || c.kinds?.includes(type)),
        )
        if (!matches.length) return ''
        const ids = [...new Set(matches.map((c) => c.id))]
        const affects = matches.filter(
          (c) => c.kinds?.includes('rule') || meaning[classification(entry, c)] === 'changed',
        )
        const overview = Object.entries(types)
          .map(([k, label]) => {
            const n = matches.filter((c) => c.kinds?.includes(k)).length
            return n ? label + ' ' + n : ''
          })
          .filter(Boolean)
        const edits = matches.filter(
          (c) => c.kinds?.includes('text') && !c.kinds.includes('rule') && find(c.id),
        )
        const classify =
          !edits.length || entry === book.history[0]
            ? ''
            : `<details class="assess"><summary>Review changes in meaning</summary><p>Mark any text edits that change the rule. Your choices stay in this browser.</p>${edits
                .map((c) => {
                  const k = classification(entry, c)
                  return `<label><span>${esc(c.title)} · ${cap(c.tier)}</span><select data-meaning="${esc(k)}">${[
                    ['', 'Undecided'],
                    ['words', 'Wording only'],
                    ['changed', 'Meaning changed'],
                  ]
                    .map(
                      ([v, label]) =>
                        `<option value="${v}" ${meaning[k] === v ? 'selected' : ''}>${label}</option>`,
                    )
                    .join('')}</select></label>`
                })
                .join('')}</details>`
        return `<details class="edition" ${!idx || where || type || layer ? 'open' : ''}><summary>${esc(humanDate(entry.at))}<small>${plural(ids.length, 'section')}${overview.length ? ' · ' + overview.join(' · ') : ''}</small></summary>
    ${entry === book.history[0] ? '' : reviewScope(affects)}
    ${ids
      .map((id) => {
        const rows = matches.filter((c) => c.id === id)
        const links = rows
          .map((r) => {
            const label = esc(cap(r.tier) + ' ' + r.action)
            const link =
              find(r.id) && tiers.includes(r.tier) && r.action !== 'removed' && has(find(r.id), r.tier)
                ? `<a href="${tierLink(r.id, r.tier)}">${label}</a>`
                : label
            return (
              '<div>' +
              link +
              (r.kinds ? ' <span class="kinds">' + r.kinds.map((k) => types[k]).join(', ') + '</span>' : '') +
              '</div>'
            )
          })
          .join('')
        return '<div class="delta"><span>' + esc(rows[0].title) + '</span><div>' + links + '</div></div>'
      })
      .join('')}${classify}</details>`
      })
      .join('') || '<p>No changes in this selection.</p>'
  for (const select of $$('[data-meaning]'))
    select.onchange = () => {
      const k = select.dataset.meaning
      meaning[k] = select.value
      try {
        localStorage.setItem(meaningKey, JSON.stringify(meaning))
      } catch {}
      const y = select.getBoundingClientRect().top
      showHistory()
      const next = $$('[data-meaning]').find((item) => item.dataset.meaning === k)
      next.closest('.edition').open = true
      next.closest('.assess').open = true
      next.focus({ preventScroll: true })
      window.scrollBy(0, next.getBoundingClientRect().top - y)
    }
}
$('.filter').insertAdjacentHTML(
  'beforeend',
  '<select aria-label="Change type"><option value="">All changes</option>' +
    Object.entries(types)
      .map(([k, label]) => '<option value="' + k + '">' + label + '</option>')
      .join('') +
    '</select>',
)
$$('.filter select').forEach((el) => (el.onchange = showHistory))
showHistory()
function update() {
  const marks = new Map()
  for (const p of drafts)
    if (p.base === book.revision && !p.wording)
      for (const q of impact(p.id, p.tier)) marks.set(cell(q.id, q.tier), 'review')
  for (const p of drafts) if (p.base === book.revision) marks.set(cell(p.id, p.tier), 'draft')

  for (const el of $$('.passage')) {
    const n = find(el.dataset.id)
    const tags = summary(n, marks)
    const note = $('.notice', el)
    note.hidden = !tags
    note.textContent = tags ? 'Draft affects ' + tags : ''
    const treeLabel = $('.tree [data-section="' + n.id + '"]')
    const hasChildDraft = n.children.some((child) => flatten(child).some((c) => summary(c, marks)))
    treeLabel.classList.toggle('in-branch', !tags && hasChildDraft)
    treeLabel.textContent = tags ? note.textContent : hasChildDraft ? 'Draft in this section' : ''
    treeLabel.hidden = !treeLabel.textContent
    for (const d of $$('.disclosure', el)) {
      const key = cell(n.id, d.dataset.pref === 'decisions' ? 'what' : d.dataset.pref)
      if (marks.has(key)) d.dataset.review = marks.get(key)
      else delete d.dataset.review
    }
  }
  $('header [href="#changes"]').innerHTML =
    icon('changes') + 'Changes' + (drafts.length ? ' (' + drafts.length + ')' : '')
  const panel = $('#drafts')
  panel.innerHTML =
    '<h2>Your drafts</h2>' +
    (drafts.length
      ? '<p>' +
        (persisted ? 'Saved in this browser.' : 'Storage unavailable. Export before leaving.') +
        ' Published checks cover the original spec.</p>' +
        drafts
          .map((p, i) => {
            const current = p.base === book.revision && find(p.id)
            return (
              '<div class="draft"><b>' +
              esc(p.title) +
              ' · ' +
              cap(p.tier) +
              '</b><small>' +
              esc(humanDate(p.at)) +
              '</small><p>' +
              esc(p.note) +
              '</p>' +
              (current
                ? p.wording
                  ? '<small>Wording only</small>'
                  : '<details><summary>Review if accepted</summary>' + impactList(p.id, p.tier) + '</details>'
                : '<small>Earlier build. Review the current text before proposing again.</small>') +
              '<div class="actions">' +
              (find(p.id)
                ? '<a href="' +
                  tierLink(p.id, p.tier) +
                  '">Read section</a><button data-edit="' +
                  i +
                  '">Edit</button>'
                : '') +
              '<button data-remove="' +
              i +
              '">Discard</button></div></div>'
            )
          })
          .join('') +
        '<button id="export">Export drafts ↓</button>'
      : '<p>Open the <b>•••</b> menu beside a heading in the book and choose <b>Propose change</b>.</p>')
  for (const b of $$('[data-edit]', panel))
    b.onclick = () => {
      const p = drafts[b.dataset.edit]
      propose(p.id, p.tier, p)
    }
  for (const b of $$('[data-remove]', panel))
    b.onclick = () => {
      drafts.splice(+b.dataset.remove, 1)
      saveDrafts()
    }
  if (drafts.length)
    $('#export').onclick = () => {
      const proposal = drafts.map((p) => ({
        ...p,
        review: p.wording ? [] : p.base === book.revision ? impact(p.id, p.tier) : null,
      }))
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(proposal, null, 2)], { type: 'application/json' }),
      )
      a.download = root.id + '-proposals.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    }
}
update()
function route() {
  let path
  try {
    path = decodeURIComponent(location.hash.slice(1))
  } catch {
    path = 'book'
  }

  const [part, tier] = path.split('/')
  const view = ['map', 'changes', 'source'].includes(part) ? part : 'book'
  const section = find(part)
  closeMenu()
  prefs.open = false
  if (view === 'changes') {
    const filters = $$('.filter select')
    if (tier && find(tier)) {
      filters[0].value = tier
      filters[1].value = ''
      filters[2].value = ''
    } else if (!tier) filters.forEach((el) => (el.value = ''))
    showHistory()
  }
  showMenu(false)
  for (const name of ['book', 'map', 'source', 'changes']) $('#' + name).hidden = name !== view
  for (const a of $$('.bar nav a')) a.setAttribute('aria-current', a.hash === '#' + view ? 'page' : 'false')
  for (const a of $$('#rail a'))
    a.setAttribute(
      'aria-current',
      a.hash === (section ? href(section) : '#book') && view === 'book' ? 'location' : 'false',
    )
  if (view === 'source') {
    const file = sources[Number(path.split('/')[1])] || sources[0]
    $$('.files a').forEach((a, i) => a.setAttribute('aria-current', file === sources[i] ? 'page' : 'false'))
    $('#source code').innerHTML = esc(file.text).replace(
      /^(```(?:jibe|ts|js|bash|sh)\n)([\s\S]*?)(^```)/gm,
      (_, a, body, b) =>
        a + '<span class="' + (/^```(?:sh|bash)/.test(a) ? 'sh' : 'ts') + '">' + body + '</span>' + b,
    )
    $('#copy').textContent = 'Copy'
    $('#copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(file.text)
        $('#copy').textContent = 'Copied'
      } catch {
        const r = new Range()
        r.selectNodeContents($('#source code'))
        getSelection().removeAllRanges()
        getSelection().addRange(r)
        $('#copy').textContent = 'Selected'
      }
    }
  }

  if (section) {
    const el = document.getElementById(section.id)
    const local = $('.passage', el)
    const link = tier === 'why' || tier === 'how' ? $('.' + tier, local) : $('.compact .decisions', local)
    if (link) link.open = true
    if (section === root && !link) window.scrollTo(0, 0)
    else (link || el).scrollIntoView({ block: 'start' })
  } else window.scrollTo(0, 0)
}
window.addEventListener('hashchange', route)
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (a && a.hash === location.hash) {
    e.preventDefault()
    route()
  }
})
route()
