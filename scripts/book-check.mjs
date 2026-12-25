// Run with Node 24 after npm install --no-save --ignore-scripts jsdom@26
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildBook } from '../src/book.ts'

const { JSDOM } = createRequire(import.meta.url)('jsdom')
const root = mkdtempSync(join(tmpdir(), 'jibe-book-ui-'))
const read = (name) => readFileSync(join(root, 'out', name), 'utf8')
let window
async function open(markdown) {
  writeFileSync(join(root, 'SPEC.mdx'), markdown)
  await buildBook(root, 'out', true)
  window?.close()
  window = new JSDOM(read('index.html'), { url: 'https://example.test/#map', runScripts: 'outside-only' })
    .window
  window.scrollTo = () => {}
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.eval(read('book.js'))
  return (s) => window.document.querySelector(s)
}

try {
  const text =
    '# Shop\n\n## Orders\n\n### [Shipping](#delivery)\n\nFree for orders of $50 or more.\n\n## Returns\n\n### Refunds'
  const first = await open(text)
  const branch = first('.tree a[href="#orders"]').closest('details')
  const sibling = first('.tree a[href="#returns"]').closest('details')
  assert(first('.tree details').open)
  assert(!branch.open && !sibling.open)
  branch.querySelector('summary').click()
  assert(branch.open && !sibling.open)
  first('.fold').click()
  assert(branch.open && sibling.open)
  first('.fold').click()
  assert(!branch.open && !sibling.open)
  first('.fold').click()
  const title = first('.tree a[href="#delivery"]')
  assert(title.textContent.includes('Shipping'))
  const navigated = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }))
  title.click()
  await navigated
  assert(!first('#book').hidden && first('#map').hidden)
  assert(branch.open)
  const missing = await open(text + '\n\n<Tests file="missing.test.ts" />')
  const returns = missing('.tree a[href="#returns"]').closest('details')
  assert(returns.open)
  returns.querySelector('summary').click()
  assert(!returns.open && returns.querySelector('summary .unknown'))
  assert(!missing('.tree a[href="#orders"]').closest('details').open)
  const single = await open('# Shop\n\nOne section.')
  assert(single('.fold').hidden)
  assert(!single('.tree details'))
  console.log('Map folding, navigation, hidden evidence and a one-section book passed.')
} finally {
  window?.close()
  rmSync(root, { recursive: true, force: true })
}
