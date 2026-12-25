import { createRequire } from 'node:module'
import { KnownError, program } from './errors.ts'

const full =
  ' Use the full ' + program + ' CLI. See https://github.com/diwank-memstore/ax#install-the-cli'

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
    throw new KnownError('This check needs TypeScript.' + full)
  }
}

// The same for a command that can't load at all without its packages. A missing
// file of our own is a bug, and Node says "module" instead of "package" for it.
export async function withPackages<T>(command: string, load: () => Promise<T>) {
  try {
    return await load()
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException
    if (code !== 'ERR_MODULE_NOT_FOUND' || !message.startsWith('Cannot find package')) throw error
    throw new KnownError(command + ' needs packages that the plugin leaves out.' + full)
  }
}
