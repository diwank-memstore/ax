// Comments on a passage. Select some text and press Comment. That copies the text as a quote to paste
// into the comment box, because giscus runs in its own frame and can't be given any text. A comment
// that starts with a quote is then shown beside the passage, for as long as the page still has it.
// passages.json has those comments. scripts/site-comments.mjs writes it each time the site is published.
const box = document.querySelector('.giscus')
const main = document.querySelector('main')
const skip = 'h1, h2, h3, nav, svg, button, summary, .send, .key, .comments, .remarks'
const shortest = 8
const longest = 600
const make = (tag, props, ...children) => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}
const squash = (text) => text.replace(/\s+/g, '')
const element = (node) => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)
const part = (node) => element(node).closest('article, main > *')
// The heading a piece of text belongs to. In a principle, that's the principle.
const heading = (node) =>
  element(node).closest('article')?.querySelector('h3 a') ??
  [...main.querySelectorAll('h2[id]')].findLast((h2) => h2.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
const address = (title) => title && (title.id || title.hash.slice(1))

function texts(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest(skip)) nodes.push(walk.currentNode)
  return nodes
}

// The pieces of text in a range, as [node, start, end].
const pieces = (range) =>
  texts(element(range.commonAncestorContainer))
    .filter((node) => range.intersectsNode(node))
    .map((node) => [node, node === range.startContainer ? range.startOffset : 0, node === range.endContainer ? range.endOffset : node.length])
    .filter(([node, start, end]) => node.data.slice(start, end).trim())

// Find a quote, ignoring spaces and line breaks.
function find(quote, root) {
  const places = []
  let text = ''
  for (const node of texts(root))
    for (let i = 0; i < node.length; i++)
      if (/\S/.test(node.data[i])) {
        text += node.data[i]
        places.push([node, i])
      }
  const want = squash(quote)
  const at = want.length < shortest ? -1 : text.indexOf(want)
  if (at < 0) return
  const range = new Range()
  range.setStart(...places[at])
  const [last, i] = places[at + want.length - 1]
  range.setEnd(last, i + 1)
  return range
}

// Copying what you selected.
const add = make('button', { type: 'button', className: 'remark-add', textContent: 'Comment', hidden: true })
document.body.append(add)
const hint = make('p', { hidden: true })
hint.setAttribute('role', 'status')
box.before(hint)
let copied
let dragging = false
let tapping = false
let waiting

// The hidden line says which part of the page the quote is from, in case the same words are there twice.
function quote(range) {
  const parts = pieces(range)
  if (!parts.length) return
  // Half a word at either end is almost always a slip.
  const [first, start] = parts[0]
  const [last, , end] = parts.at(-1)
  parts[0][1] = start - first.data.slice(0, start).match(/\S*$/)[0].length
  parts.at(-1)[2] = end + last.data.slice(end).match(/^\S*/)[0].length
  let block
  let text = ''
  for (const [node, from, to] of parts) {
    const next = node.parentElement.closest('p, li, td, th, dt, dd, pre, blockquote, article, section')
    text += (block && next !== block ? ' ' : '') + node.data.slice(from, to)
    block = next
  }
  text = text.replace(/\s+/g, ' ').trim()
  if (squash(text).length < shortest || text.length > longest) return
  const id = address(heading(first))
  return `> ${text.replace(/[\\`*_[\]<>#~|&$]/g, '\\$&')}\n\n${id ? `<!-- on #${id} -->\n\n` : ''}`
}
function offer() {
  const selection = getSelection()
  const range = !dragging && selection.rangeCount && !selection.isCollapsed && selection.getRangeAt(0)
  copied = range && main.contains(range.commonAncestorContainer) ? quote(range) : undefined
  add.hidden = !copied
  if (!copied) return
  // Beside the selection. On a touch screen, the style sheet keeps it at the bottom instead, or at the
  // top if the selection is in the way, because a tap on selected text goes to the phone's own menu.
  const { top, bottom, left, right } = range.getBoundingClientRect()
  add.classList.toggle('above', bottom > innerHeight - 96 && top > 96)
  add.style.setProperty('--top', Math.min(bottom + 8, innerHeight - 56) + scrollY + 'px')
  add.style.setProperty('--left', Math.max(56, Math.min((left + right) / 2, document.documentElement.clientWidth - 56)) + 'px')
}
// Wait for the selection to settle, since phones move it with handles that send no pointer events.
// Tapping the button clears the selection on an iPhone before the click arrives, so keep it until then.
const soon = () => {
  clearTimeout(waiting)
  if (!tapping) waiting = setTimeout(offer, 250)
}
document.addEventListener('selectionchange', soon)
addEventListener('scroll', () => add.hidden || soon(), { passive: true })
// Only a mouse says reliably when it's done. An iPhone can take over a long press without a word.
addEventListener('pointerdown', (e) => {
  dragging = e.pointerType === 'mouse' && e.target !== add
  if (dragging) add.hidden = true
})
for (const end of ['pointerup', 'pointercancel'])
  addEventListener(end, () => {
    dragging = false
    soon()
  })
add.addEventListener('mousedown', (e) => e.preventDefault()) // Keep the selection where the browser lets us.
add.addEventListener('pointerdown', () => {
  tapping = true
  clearTimeout(waiting)
  setTimeout(() => {
    tapping = false
    soon()
  }, 1000)
})
add.addEventListener('click', async (e) => {
  e.stopPropagation() // app.js would close the open principle.
  const text = copied
  try {
    await navigator.clipboard.writeText(text)
    hint.textContent = 'Your selection is copied. Paste it into the box and write your comment below it. It takes a few minutes to appear beside the text.'
  } catch {
    hint.replaceChildren('Copy this into the box and write your comment below it. It takes a few minutes to appear beside the text.', make('textarea', { readOnly: true, value: text }))
  }
  hint.hidden = false
  add.hidden = true
  getSelection().removeAllRanges()
  // On the front page, app.js closes the open principle when the address changes.
  if (location.hash === '#comments') document.getElementById('comments').scrollIntoView()
  else location.hash = '#comments'
})

// Showing the comments. Only these elements are kept from what people wrote, without their attributes.
const kept = 'p, br, a, code, pre, em, strong, del, ul, ol, li, blockquote'
function clean(node) {
  if (node.nodeType === Node.TEXT_NODE) return [node.data]
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const inside = [...node.childNodes].flatMap(clean)
  if (!node.matches(kept)) return inside
  const link = node.matches('a') && node.getAttribute('href')
  if (node.matches('a') && !link?.startsWith('https://')) return inside
  return [make(node.localName, link ? { href: link, rel: 'nofollow noopener' } : {}, ...inside)]
}
const parse = (html) => new DOMParser().parseFromString(html, 'text/html').body
const remark = ({ by, url }, body) => make('div', { className: 'remark' }, make('p', { className: 'source' }, make('a', { href: url, textContent: by })), ...[...body.childNodes].flatMap(clean))

const card = make('aside', { className: 'remarks', hidden: true })
card.setAttribute('aria-label', 'Comments on this passage')
let shown
function close() {
  card.hidden = true
  shown?.setAttribute('aria-expanded', 'false')
  shown = undefined
}
function toggle(count, remarks) {
  const again = shown === count
  close()
  if (again) return
  card.replaceChildren(...remarks)
  const block = count.closest('p, li, td, dd, blockquote')
  if (block?.matches('p, blockquote')) block.after(card)
  else (block ?? count.parentElement).append(card)
  card.hidden = false
  shown = count
  count.setAttribute('aria-expanded', 'true')
}
// Listen first, so that Escape closes the comments and leaves the principle open.
addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Escape' || !shown) return
    e.stopImmediatePropagation()
    const count = shown
    close()
    count.focus()
  },
  true,
)

function mark(range) {
  return pieces(range).map(([node, start, end]) => {
    const piece = new Range()
    piece.setStart(node, start)
    piece.setEnd(node, end)
    const el = make('mark', {})
    piece.surroundContents(el)
    return el
  })
}
async function load() {
  const response = await fetch('passages.json', { cache: 'no-cache' })
  if (!response.ok) throw new Error('passages.json: ' + response.status)
  const passages = new Map()
  for (const comment of (await response.json())[box.dataset.term] ?? []) {
    const body = parse(comment.html)
    const quoted = body.querySelector('blockquote')
    if (!quoted) continue
    quoted.remove()
    const home = comment.on && document.getElementById(comment.on)
    const key = squash(quoted.textContent) + ' ' + (home ? comment.on : '')
    if (!passages.has(key)) passages.set(key, { quoted: quoted.textContent, home: home && part(home), remarks: [] })
    const replies = comment.replies.map((reply) => remark(reply, parse(reply.html)))
    replies.forEach((reply) => reply.classList.add('reply'))
    passages.get(key).remarks.push(remark(comment, body), ...replies, make('p', { className: 'source' }, make('a', { href: comment.url, textContent: 'Reply on GitHub' })))
  }
  const counts = new Map()
  for (const { quoted, home, remarks } of passages.values()) {
    const range = (home && find(quoted, home)) ?? find(quoted, main)
    if (!range) continue // The page has changed since. The comment is still in the thread.
    const number = remarks.filter((el) => el.matches('.remark')).length
    const count = make('button', { type: 'button', className: 'remark-count', textContent: number })
    count.setAttribute('aria-label', number === 1 ? '1 comment on this passage' : number + ' comments on this passage')
    count.setAttribute('aria-expanded', 'false')
    count.addEventListener('click', (e) => {
      e.stopPropagation()
      toggle(count, remarks)
    })
    const end = mark(range).at(-1)
    ;(end.closest('a') ?? end).after(count)
    const title = heading(end)
    if (title) counts.set(title, (counts.get(title) ?? 0) + 1)
  }
  // A small number of highlighted passages on each heading, and beside its name in the contents.
  for (const [title, n] of counts)
    for (const el of [title, document.querySelector(`.outline a[href="#${address(title)}"]`)]) {
      const number = make('span', { className: 'passages', title: n === 1 ? '1 passage with comments' : n + ' passages with comments' })
      number.dataset.n = n // Drawn by the style sheet, so it doesn't become part of the title.
      const words = el?.firstChild
      if (words) words.replaceWith(make('span', {}, words.cloneNode(), number)) // One element, so they wrap together.
    }
}
load()
