// Comments through giscus. Each page has its own thread in the repository's discussions.
// The thread is found by data-term, so changing a page's title or address doesn't lose its comments.
const box = document.querySelector('.giscus')
const script = document.createElement('script')
Object.assign(script.dataset, {
  repo: 'diwank-memstore/ax',
  repoId: 'R_kgDOWdrq8g',
  category: 'General',
  categoryId: 'DIC_kwDOWdrq8s4DOPyM',
  mapping: 'specific',
  term: box.dataset.term,
  strict: '1',
  reactionsEnabled: '1',
  emitMetadata: '0',
  inputPosition: 'top',
  // giscus loads this from its own page, so it needs the full address.
  theme: 'https://diwank-memstore.github.io/ax/giscus.css',
  lang: 'en',
  loading: 'lazy',
})
script.src = 'https://giscus.app/client.js'
script.crossOrigin = 'anonymous'
script.async = true
box.after(script)
