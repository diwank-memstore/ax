import type { Report, Sample, Target } from './model.ts'

const css = `
:root{--ink:#1e2830;--mut:#5a6871;--sub:#40525d;--line:#dce2e5;--purple:#5943b8;--lilac:#f0edff;--grey:#eef2f4;--amber:#8a5411;--peach:#fff0d7;--green:#11655b;--mono:'SFMono-Regular',Consolas,'Liberation Mono',monospace}
*{box-sizing:border-box}
body{margin:0;background:#f5f7f8;color:var(--ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;overflow-wrap:anywhere}
button,select{font:inherit;color:inherit;cursor:pointer;border:none;padding:0;background:none}
button:hover{color:var(--purple)}
:focus-visible{outline:3px solid #9987ea;outline-offset:-2px}
button svg{vertical-align:middle}
a{color:var(--purple)}
h1,h2,h3,p{margin:0}
h1{font-weight:650;letter-spacing:-.7px;font-size:21px}
h2{font-size:24px;font-weight:660;letter-spacing:-.75px;line-height:1.28}
h3{font-size:16px;font-weight:650;letter-spacing:-.28px}
code,pre,.mono{font-family:var(--mono);font-size:12.5px;font-weight:400;letter-spacing:-.2px}
small,.small{font-size:12px;color:var(--mut)}
.wrap{max-width:1312px;padding:0 36px;margin:auto}
header{background:white;border-bottom:1px solid var(--line)}
header .line{height:68px}
.line,.row,.tabs,.split,.legend{display:flex;align-items:center;gap:12px}
.row,.legend{flex-wrap:wrap}.grow{flex:1;min-width:0}
.action,select{font-weight:580;font-size:12.5px;padding:7px 11px;border-radius:7px;border:1px solid #cfd7dc;background:white}
.action.main{background:var(--ink);color:white;border-color:var(--ink)}
.action.main:hover{background:var(--purple);border-color:var(--purple)}
.eyebrow{font-size:10.5px;font-weight:670;color:var(--mut);line-height:1.5;text-transform:uppercase;letter-spacing:1.1px}
.cmd{border-left:1px solid #d2d8df;color:var(--mut);padding-left:14px;margin-left:3px}
.compare{margin:22px 0;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(213px,100%),1fr))}
.project{border-radius:11px;text-align:left;background:white;border:1px solid #d3dbe0;display:block;padding:14px 16px}
.project[aria-pressed=true]{border-color:#7258da;box-shadow:inset 0 0 0 1px #7258da;background:#faf9ff}
.project b{font-size:15px;letter-spacing:-.3px;font-weight:630}
.project .small{margin-top:6px}
.project .line{gap:6px;flex-wrap:wrap}
.rail{height:5px;display:flex;overflow:hidden;border-radius:3px;background:#dce2e5;margin-top:10px;gap:2px}
.rail span{min-width:4px;border-radius:2px}
.diff{background:#7663d9}.match{background:#cdd6dd}.unclear{background:#e6aa54}
.commit{margin:24px 0 19px}
.commit h2{margin:7px 0 6px}
.commit .mono{color:var(--mut)}
.statgrid{background:#202b34;border-radius:13px;display:grid;grid-template-columns:1fr 1fr 1.65fr .9fr;padding:18px 0}
.stat{padding:0 22px;text-align:left;border-left:1px solid #3c4850;display:flex;flex-direction:column;gap:5px;justify-content:space-between;color:#fff}
.stat:first-child{border:0}.stat .eyebrow{color:#c3cdd5}
.stat strong{font-weight:550;font-size:27px;line-height:1.28;letter-spacing:-.8px;color:white;font-variant-numeric:tabular-nums}
.stat small{color:#ccd5db;font-size:12px}
.stat strong span{color:#b9c7d1;font-size:19px;font-weight:400;letter-spacing:-.4px}
.stat strong.cta{color:#ffce80}
button.stat:hover strong{text-decoration:underline}
.legend{color:#d6dfe6;font-size:12px;gap:4px 14px}
.legend i{display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px}
.stat .rail{height:8px;background:#3d4d58;margin:4px 0;border-radius:3px}
.baseline{background:#6edac0}.candidate{background:#b4a4ff}.generated{background:#eec077}
.grid{display:grid;grid-template-columns:minmax(265px,310px) minmax(0,1fr);align-items:start;gap:18px;margin-top:20px}
.panel{background:white;border:1px solid var(--line);border-radius:13px;overflow:hidden}
.split{justify-content:space-between;padding:15px 17px;border-bottom:1px solid var(--line)}
.targets{max-height:620px;overflow:auto}
.target{border-left:3px solid transparent;border-bottom:1px solid #e7ebed;display:block;width:100%;text-align:left;padding:14px}
.target:last-child{border-bottom:0}.target:hover{background:#f7f7fc}
.target[aria-pressed=true]{border-left-color:var(--purple);background:#f3f1ff}
.target .mono{font-weight:620;font-size:13px;line-height:1.45}
.target .small{margin-top:5px;font-size:11.6px}
.tag{display:inline-block;border-radius:5px;padding:3px 7px;font-size:11.5px;font-weight:610;white-space:nowrap;line-height:1.4;background:var(--grey);color:var(--mut)}
.tag.purple{color:var(--purple);background:var(--lilac)}
.tag.yellow{color:var(--amber);background:var(--peach)}
.subtext{color:var(--mut);font-size:12.5px;line-height:1.6}
.notes{padding:14px 5px}
.notes p+p{margin-top:9px}
.tabs{padding:0 21px;gap:22px;border-bottom:1px solid var(--line);overflow-x:auto}
.tabs button{font-size:13px;line-height:1.4;font-weight:630;color:var(--mut);background:none;white-space:nowrap;padding:16px 0 13px;border-bottom:3px solid transparent}
.tabs button:hover,.tabs [aria-pressed=true]{color:var(--purple);border-color:currentColor}
.content{padding:21px 22px 20px;min-height:310px}
.name{font:600 20px/1.3 var(--mono);letter-spacing:-.6px}
.where{color:var(--mut);font:12px/1.5 var(--mono);margin:4px 0 0}
.alert,.empty{margin:14px 0 0;padding:12px 14px;font-size:13px;background:var(--peach);color:var(--amber);border-radius:8px}
.empty{background:#f5f6f9;color:var(--mut)}
.filters,.pages{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px}
.filters{margin:18px 0 12px;justify-content:space-between}
.pages{margin-top:14px}
select{max-width:100%;font-size:12px;padding:6px 8px}
button:disabled{cursor:default;color:#a0a9b1}
table{border-collapse:collapse;table-layout:fixed;width:100%;text-align:left}
th{color:var(--mut);font-size:10px;text-transform:uppercase;letter-spacing:1px;background:#f2f5f7;padding:9px}
td{padding:12px 9px;vertical-align:top;border-bottom:1px solid #e8ecef;font-size:13px}
td code{line-height:1.6;white-space:pre-wrap;tab-size:2}
mark{padding:1px 0;border-radius:2px}
.old{color:#893636;background:#ffe9e9}
.new{color:#0a6453;background:#d6f4e7}
.crumb{font-size:11.5px;color:var(--mut);margin-top:5px}
.dot{display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:4px}
.dot.baseline{background:#218879}.dot.candidate{background:#8770df}.dot.generated{background:#cc8937}
.file{display:block;font-size:11px;font-family:var(--mono);line-height:1.45;margin-top:4px;color:var(--mut)}
details{margin:12px 0 0;border:1px solid var(--line);border-radius:8px;padding:12px}
td details{margin:0;padding:0;border:none}
summary{cursor:pointer;font-weight:600;font-size:13px}
.link{color:var(--purple);font-weight:620;font-size:12.5px}
.segment{border-top:1px solid var(--line);margin-top:15px;padding-top:15px}
.segment p{margin:6px 0 8px}
.path{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:13px 0}
.node{border-radius:6px;border:1px solid var(--line);background:#f5f7f9;display:inline-block;padding:8px 10px;font:12px/1.45 var(--mono);max-width:100%}
.path .node:first-child{border-color:#c4b6f5;color:var(--purple);background:var(--lilac)}
.path .node:last-child{border-color:#dfbd83;color:var(--amber);background:#fff5e2}
footer{padding:18px 0 28px;font-size:12px;color:var(--mut)}
dialog{margin:auto;width:min(535px,93vw);border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 55px #1d27383d;padding:23px;color:var(--ink)}
dialog::backdrop{background:#101b2a75}
dialog h3{margin:14px 0 4px}
@media(max-width:1040px){.wrap{padding:0 20px}.stat{padding:0 15px}.grid{grid-template-columns:260px minmax(0,1fr);gap:12px}.content{padding:17px}.compare{grid-template-columns:repeat(auto-fit,minmax(min(179px,100%),1fr))}}
@media(max-width:855px){.grid{grid-template-columns:minmax(0,1fr)}.targets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-height:260px}.target{padding:10px}.notes{padding:9px 4px}.notes p+p{margin-top:4px}.statgrid{grid-template-columns:repeat(2,minmax(0,1fr));padding:0;overflow:hidden}.stat{border-bottom:1px solid #3c4850;padding:14px 18px}.stat strong{font-size:24px}.cmd{display:none}.commit h2{font-size:20px}}
@media(max-width:620px){.wrap{padding:0 12px}header .line{height:56px;gap:7px}header svg{width:25px}h1{font-size:17px}.action{font-size:12px;padding:6px 8px}.hide{display:none}.compare{display:flex;overflow:auto;margin:15px 0;gap:7px;scroll-snap-type:x mandatory}.project{flex:0 0 76%;scroll-snap-align:start;padding:12px}.commit{margin:16px 0}.stat{padding:12px}.stat .eyebrow{font-size:10px}.stat small,.legend{font-size:11px}.stat strong{font-size:21px}.target .line{display:block}.target .tag{margin-top:4px}.tabs{gap:16px;padding:0 13px}.tabs button{font-size:12px}.content{padding:14px}.stat .rail{height:7px}.filters{gap:7px}table,tbody,tr,td{display:block;width:100%}thead{display:none}td{padding:3px 2px;border:none}td::before{content:attr(data-label);display:block;text-transform:uppercase;letter-spacing:.8px;font-size:10px;font-weight:660;color:var(--mut)}tr{padding:10px 0;border-top:1px solid var(--line)}.name{font-size:18px}}
`

// Included as text by render. Everything needed by the browser is local.
function launch(reports: Report[]) {
  const $ = (id: string) => document.getElementById(id)!
  const esc = (x: unknown) =>
    String(x ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
  const fmt = (n: number) => n.toLocaleString('en-US')
  const short = (s: string) => esc(s.replace(/^([a-f0-9]{8})[a-f0-9]{20,}/, '$1'))
  const plural = (n: number, noun: string) => fmt(n) + ' ' + noun + (n === 1 ? '' : 's')
  const badge = (s: string, c = '') => `<span class="tag ${c}">${esc(s)}</span>`
  const mark = (t: Target) =>
    badge(
      t.status === 'no difference found'
        ? 'Matched sample'
        : t.status === 'changed'
          ? 'Changed'
          : t.status,
      t.status === 'changed' ? 'purple' : t.status === 'no difference found' ? '' : 'yellow',
    )
  const originChoices = ['baseline', 'generated', 'candidate'] as const
  const counts = (t: Target) =>
    t.samples.reduce((acc, s) => (acc[s.result]++, acc), { different: 0, same: 0, inconclusive: 0 })
  const rank = (t: Target) => (t.status === 'changed' ? 0 : t.status === 'no difference found' ? 2 : 1)
  const panel = (r: Report) => r.targets.slice().sort((x, y) => rank(x) - rank(y))
  let ix = 0,
    pick = 0,
    tab = 'cases',
    page = 0,
    origin = 'all',
    filter = 'all',
    size = 10
  const rail = (entries: [string, number][]) =>
    `<div class="rail" aria-hidden="true">${entries.map(([c, n]) => (n ? `<span class="${c}" style="flex:${Number(n)}"></span>` : '')).join('')}</div>`
  function summary() {
    $('projects').innerHTML =
      reports.length === 1
        ? ''
        : reports
            .map((r, i) => {
              const s = r.summary
              return `<button class="project" data-index="${i}" aria-pressed="${ix === i}">
      <div class="line"><b class="grow">${esc(r.targets[0]?.name || r.repo)}</b>${badge(s.changed + ' changed', s.changed ? 'purple' : '')}</div>
      <div class="small">${esc(r.repo)} · ${short(r.head)}</div><div class="small">${fmt(s.differences)} / ${fmt(s.attempts - s.inconclusive)} compared calls differ</div>
      ${rail([
        ['diff', s.differences],
        ['match', s.attempts - s.inconclusive - s.differences],
        ['unclear', s.inconclusive],
      ])}</button>`
            })
            .join('')
    const r = reports[ix],
      s = r.summary
    $('cmd').textContent = 'jibe diff ' + r.ref
    $('commit').innerHTML =
      `<div class="eyebrow">${esc(r.repo)} &nbsp; / &nbsp; Zero annotations</div><h2>${esc(r.title || r.repo)}</h2>
     <div class="row mono"><span title="${esc(r.base)}">${esc(r.ref)} · ${short(r.base)}</span> → <span title="${esc(r.head)}">${short(r.head)}</span><span>·</span><button class="link" data-tab="paths">${plural(r.files.length, 'file')} changed</button></div>`
    $('stats').innerHTML =
      `<div class="stat"><div class="eyebrow">Changed exports</div><strong>${s.changed} <span>/ ${s.sampled} sampled</span></strong><small>${s.unknown} unknown · ${r.targets.length} candidates</small></div>
    <div class="stat"><div class="eyebrow">Output differences</div><strong>${fmt(s.differences)} <span>/ ${fmt(s.attempts - s.inconclusive)} compared</span></strong><small>${fmt(s.inconclusive)} inconclusive</small></div>
    <div class="stat"><div class="eyebrow">Differences by input source</div>${rail(originChoices.map((k) => [k, s[k]]))}<div class="legend">${originChoices.map((k) => `<span><i class="${k}"></i>${esc(k[0].toUpperCase() + k.slice(1))} ${r.targets.flatMap((t) => t.samples).filter((p) => p.origin === k && p.result === 'different').length}/${fmt(s[k])}</span>`).join('')}</div></div>
    <button class="stat" data-tab="holes"><span class="eyebrow">Open work</span><strong class="cta">${plural(r.holes.length, 'hole')} →</strong><small>Things to decide or check</small></button>`
    $('notes').innerHTML =
      `<p>Each export is a candidate for a behavior spec. Matching samples leave other inputs open.</p>${r.notes.map((n) => `<p>${esc(n)}</p>`).join('')}`
    $('targets').innerHTML =
      panel(r)
        .map((t, i) => {
          const c = counts(t)
          return `<button class="target" data-pick="${i}" title="${esc(t.id)}"><div class="line"><div class="mono grow">${esc(t.name)}</div>${mark(t)}</div><div class="small">${t.samples.length ? fmt(c.different) + ' differences · ' + plural(t.samples.length, 'sample') : 'No samples'} </div></button>`
        })
        .join('') || '<p class="notes subtext">No candidate exports found.</p>'
  }
  function label(t: Target) {
    const ref = reports[ix].ref
    return `<div class="row"><h3 class="name">${esc(t.name)}</h3>${mark(t)}</div><div class="where">${esc(t.file)}${t.line ? ' · L' + t.line : ''}</div>${t.note ? `<div class="alert">${esc(t.note)}</div>` : ''}${t.newer ? `<div class="alert">This may not be your change. ${esc(ref)} has a newer ${esc(t.newer.join(', '))}.</div>` : ''}`
  }
  function trimLong(str: string, s: string) {
    return str.length > 290
      ? `<details><summary><code>${esc(str.slice(0, 90))}…</code></summary><code>${s}</code></details>`
      : '<code>' + s + '</code>'
  }
  function output(s: Sample, before: boolean) {
    const [value, other] = before ? [s.before, s.after] : [s.after, s.before]
    if (s.result !== 'different') return trimLong(value, esc(value))
    const a = Array.from(value),
      b = Array.from(other)
    let start = 0,
      end = 0
    while (start < a.length && a[start] === b[start]) start++
    while (
      end < a.length - start &&
      end < b.length - start &&
      a[a.length - end - 1] === b[b.length - end - 1]
    )
      end++
    const delta = a.slice(start, a.length - end).join('')
    return trimLong(
      value,
      esc(a.slice(0, start).join('')) +
        `<mark class="${before ? 'old' : 'new'}">${esc(delta)}</mark>` +
        esc(a.slice(a.length - end).join('')),
    )
  }
  function option(key: string, label: string, current: string) {
    return `<option value="${esc(key)}" ${current === key ? 'selected' : ''}>${esc(label)}</option>`
  }
  function cases(t: Target) {
    if (!t.samples.length)
      return (
        label(t) +
        '<div class="empty">No replayable examples for this export. Inspect its static path or open work.</div>'
      )
    const shown = t.samples.filter(
      (p) => (filter === 'all' || p.result === filter) && (origin === 'all' || p.origin === origin),
    )
    const c = counts(t)
    const selectors = `<div class="filters"><select aria-label="Filter by result" id="filter">${option('all', 'All calls · ' + t.samples.length, filter)}${option('different', 'Differences · ' + c.different, filter)}${option('same', 'Matches · ' + c.same, filter)}${option('inconclusive', 'Inconclusive · ' + c.inconclusive, filter)}</select>
    <select id="origin" aria-label="Filter by input source">${option('all', 'All input sources', origin)}${originChoices.map((k) => option(k, k[0].toUpperCase() + k.slice(1), origin)).join('')}</select></div>`
    if (!shown.length)
      return label(t) + selectors + '<div class="empty">No examples match these filters.</div>'
    const start = page * size
    return (
      label(t) +
      selectors +
      `<table><thead><tr><th style="width:42%">Input arguments</th><th>Before</th><th>After</th></tr></thead><tbody>${shown
        .slice(start, start + size)
        .map((p) => {
          const args = JSON.stringify(p.args)
          return `<tr><td data-label="Input arguments">${trimLong(args, esc(args))}<div class="crumb"><i class="dot ${esc(p.origin)}"></i>${esc(p.origin)} · ${esc(p.kind)}${p.result === 'inconclusive' ? ' · inconclusive' : ''}</div><span class="file">${p.kind === 'variation' ? 'Seed · ' : ''}${esc(p.file)}${p.line ? ' · L' + p.line : ''}</span></td>
      <td data-label="Before">${output(p, true)}</td><td data-label="After">${output(p, false)}</td></tr>`
        })
        .join('')}</tbody></table>
    <div class="pages"><span class="grow small">${fmt(start + 1)}–${fmt(Math.min(start + size, shown.length))} of ${fmt(shown.length)} calls</span>${shown.length > size ? `<button class="action" data-step="-1" ${page === 0 ? 'disabled' : ''}>Previous</button><button class="action" data-step="1" ${start + size >= shown.length ? 'disabled' : ''}>Next</button>` : ''}</div>`
    )
  }
  function paths(r: Report, t?: Target) {
    return (
      (t
        ? label(t) +
          `<div class="segment"><div class="eyebrow">Export to changed symbol</div><div class="path">${t.path.map((node) => `<span class="node">${esc(node)}</span>`).join(' → ') || 'No static path found.'}</div><p class="subtext">Static dependencies suggest which calls to replay. A path alone cannot establish which code ran.</p></div>`
        : '') +
      `<div class="segment"><h3>Changed files</h3><p class="subtext">${r.source.length} production TypeScript files among ${r.files.length} changes.</p>${r.files.map((file) => `<div class="row"><code class="grow">${esc(file)}</code>${r.source.includes(file) ? badge('Source', 'purple') : badge('Other')}</div>`).join('')}</div>`
    )
  }
  function holes(r: Report) {
    return (
      `<h3>Open work · ${esc(r.repo)}</h3><p class="subtext">Treat differences as review questions until someone confirms the intended behavior.</p>` +
      (r.holes
        .map((h) => {
          const i = panel(r).findIndex((t) => t.id === h.id)
          return `<div class="segment"><div class="row">${badge(h.kind, 'yellow')}<code>${esc(h.id)}</code></div><p>${esc(h.message)}</p>${i >= 0 ? `<button class="link" data-jump="${i}">Inspect export →</button>` : ''}</div>`
        })
        .join('') || '<div class="empty">No work items surfaced on the available evidence.</div>')
    )
  }
  function detail() {
    const r = reports[ix],
      t = panel(r)[pick]
    for (const [i, btn] of Array.from($('targets').children).entries())
      btn.setAttribute('aria-pressed', String(i === pick && tab !== 'holes'))
    $('tabs').innerHTML = [
      ['cases', 'Calls'],
      ['paths', 'Source map'],
      ['holes', 'Open work (' + r.holes.length + ')'],
    ]
      .map(([id, name]) => `<button data-tab="${id}" aria-pressed="${tab === id}">${name}</button>`)
      .join('')
    $('body').innerHTML =
      tab === 'holes'
        ? holes(r)
        : tab === 'paths'
          ? paths(r, t)
          : t
            ? cases(t)
            : '<div class="empty">No exported functions were sampled. Inspect the source map for changed files.</div>'
  }
  function select(i: number) {
    pick = i
    origin = 'all'
    page = 0
    const t = panel(reports[ix])[pick]
    filter = t?.samples.some((s) => s.result === 'different') ? 'different' : 'all'
    detail()
  }
  document.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest('button')
    if (!btn) return
    const k = btn.dataset
    if (k.index !== undefined) {
      ix = Number(k.index)
      tab = 'cases'
      summary()
      select(0)
      $('targets').scrollTop = 0
      const active = $('projects').children[ix] as HTMLElement
      $('projects').scrollLeft = active.offsetLeft - $('projects').offsetLeft
    } else if (k.pick !== undefined || k.jump !== undefined) {
      if (tab === 'holes') tab = 'cases'
      select(Number(k.pick ?? k.jump))
      if (innerWidth < 855) $('tabs').scrollIntoView()
    } else if (k.tab) {
      tab = k.tab
      detail()
      if (!btn.closest('.tabs')) $('tabs').scrollIntoView({ block: 'nearest' })
    } else if (k.step) {
      page += Number(k.step)
      detail()
      $('tabs').scrollIntoView()
    } else if (btn.id === 'guide') ($('help') as HTMLDialogElement).showModal()
    else if (btn.id === 'download') {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(reports[ix], null, 2)], { type: 'application/json' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = 'jibe-diff-' + (ix + 1) + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  })
  document.addEventListener('change', (event) => {
    const s = event.target as HTMLSelectElement
    if (s.id === 'filter') filter = s.value
    else if (s.id === 'origin') origin = s.value
    else return
    page = 0
    detail()
    $(s.id).focus()
  })
  summary()
  select(0)
}

export function render(reports: Report[]): string {
  if (!reports.length) throw new Error('Expected at least one comparison')
  const json = JSON.stringify(reports).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>jibe · Behavior diff</title><style>${css}</style></head>
<body>
<header><div class="wrap line"><svg width="32" height="32" viewBox="0 0 32 32" aria-label="jibe"><rect width="32" height="32" rx="8" fill="#5943b8"/><path fill="none" stroke="white" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="M18 12v9a4 4 0 0 1-8 1M18 7v.01"/></svg><h1>Behavior diff</h1><code id="cmd" class="cmd"></code><span class="grow"></span><button class="action" id="guide"><span class="hide">Reading </span>Guide</button><button class="action main" id="download">JSON ↓</button></div></header>
<main class="wrap"><nav id="projects" class="compare" aria-label="Comparisons"></nav>
<div id="commit" class="commit"></div><section class="statgrid" id="stats"></section>
<div class="grid"><aside><div class="panel"><div class="split"><h3>Candidate exports</h3></div><div class="targets" id="targets"></div></div><div id="notes" class="notes subtext"></div></aside><section class="panel"><div class="tabs" id="tabs"></div><div class="content" id="body"></div></section></div>
<footer>Sampled observations only. A difference can be intentional. No adherence score is inferred without reviewed requirements.</footer>
<dialog id="help"><div class="line"><h2 class="grow">Reading this review</h2><form method="dialog"><button class="action">Close ×</button></form></div>
<h3>What changed?</h3><p>Compare the observed outcomes of calls on two revisions. An export appears as changed when at least one sampled call differs. Several exports may share an underlying change. Repeated examples are not independent requirements.</p>
<h3>Where do the inputs come from?</h3><p>Baseline and candidate examples are mined from repository files. Generated cases vary baseline inputs and point to their seed locations. An input marked number puts a number from the changed code into one of these calls, and points to the line where that number is written. Arguments appear as JSON arrays. Generated inputs can fall outside the supported domain.</p>
<h3>What remains open?</h3><p>A match only covers the calls tried. Unavailable and inconclusive observations leave work for investigation. Confirm the intended output before turning an example into a requirement.</p>
<h3>Further analysis</h3><p>Export JSON to save every sampled call and the open work for the selected comparison.</p></dialog>
</main>
<script id="data" type="application/json">${json}</script><script>(${launch.toString()})(JSON.parse(document.getElementById('data').textContent));</script></body></html>`
}
