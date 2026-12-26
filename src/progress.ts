// One line on the terminal while something slow runs. Pipes, logs and agents
// get nothing, because they would keep every version of it.
const { stderr } = process
let shown = false

export function progress(text = '') {
  if (!stderr.isTTY || process.env.TERM === 'dumb' || (!text && !shown)) return
  shown = !!text
  // Stay on one row, so that the next line can replace all of it.
  stderr.write('\r\x1b[K' + text.slice(0, (stderr.columns || 80) - 1))
}
