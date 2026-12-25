import { createRequire } from 'node:module'

// A fresh plugin install has no node_modules. Probes and Node tests need
// the compiler only if there's a saved decision to replay.
let compiler: typeof import('typescript') | undefined
export function typescript(): typeof import('typescript') {
  if (compiler) return compiler
  try {
    compiler = createRequire(import.meta.url)('typescript') as typeof import('typescript')
    return compiler
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND') throw error
    throw Error(
      'This check needs TypeScript. Use the full ax CLI. See https://github.com/diwank-memstore/ax#install-the-cli',
    )
  }
}
