'use strict'
const vm = require('node:vm')
const { isBuiltin } = require('node:module')
const { file, name, inputs, units } = require('node:v8').deserialize(
  require('node:fs').readFileSync(0),
)
const bad = (text) => ({ ok: false, text })
const failed = (reason) => inputs.map(() => bad(reason))
const call = new vm.Script('Reflect.apply(__entry,undefined,__args)')
const scripts = new Map()

// A caught exception or feature check must not turn a missing capability into
// a successful observation. Record reads even if the target handles the error.
function installGlobals(realm, mark, refuse) {
  realm.global = realm
  realm.Buffer = Buffer
  realm.Blob = Blob
  realm.File = File
  realm.URL = native(URL, realm, refuse)
  realm.URLSearchParams = URLSearchParams
  realm.structuredClone = (...args) => {
    try {
      // Native clone returns host objects, so restore target-realm prototypes.
      return copy(structuredClone(...args), realm, 0, new Map())
    } catch (e) {
      mark('Unsupported structuredClone operation')
      throw e
    }
  }
  for (const name of Object.getOwnPropertyNames(globalThis)) {
    if (name in realm) continue
    Object.defineProperty(realm, name, {
      configurable: true,
      get() {
        mark('Unsupported Node global: ' + name)
        return undefined
      },
    })
  }

  // Two runs in the same time bucket can agree, then cross a bucket between
  // revisions. Explicit dates remain usable. Never invent a reference clock.
  const NativeDate = realm.Date
  const now = NativeDate.now
  const random = realm.Math.random
  const clock = () => mark('Depends on the wall clock')
  NativeDate.now = () => {
    clock()
    return now()
  }
  realm.Date = new Proxy(NativeDate, {
    apply(target, receiver, args) {
      clock()
      return Reflect.apply(target, receiver, args)
    },
    construct(target, args, ctor) {
      if (!args.length) clock()
      return Reflect.construct(target, args, ctor)
    },
  })
  NativeDate.prototype.constructor = realm.Date
  realm.Math.random = () => {
    mark('Depends on Math.random')
    return random()
  }
}

// These parts of Node give the same answer everywhere, so they can run for real.
// Leave out anything that reads the machine, the environment or the terminal.
const usable = {
  path: () => require('node:path'),
  'path/posix': () => require('node:path/posix'),
  'path/win32': () => require('node:path/win32'),
  async_hooks: () => pick('node:async_hooks', ['AsyncLocalStorage']),
  buffer: () => pick('node:buffer', ['Buffer', 'Blob', 'File']),
  crypto: () => pick('node:crypto', ['createHash', 'createHmac']),
  url: () => pick('node:url', ['URL', 'URLSearchParams', 'fileURLToPath', 'pathToFileURL']),
  util: () =>
    pick('node:util', ['format', 'inspect', 'isDeepStrictEqual', 'stripVTControlCharacters', 'types']),
}
function pick(name, keys) {
  const all = require(name)
  return Object.fromEntries(keys.map((key) => [key, all[key]]))
}

// Native code throws and returns the worker's own objects. Hand the target its
// own kind, or instanceof and the comparison would treat them as foreign.
function native(fn, realm, refuse) {
  const own = (run) => {
    let out
    try {
      out = run()
    } catch (e) {
      if (!(e instanceof Error)) throw e
      const known = ['TypeError', 'RangeError', 'URIError', 'SyntaxError'].includes(e.name)
      const error = new realm[known ? e.name : 'Error'](e.message)
      if (e.code !== undefined) error.code = e.code
      throw error
    }
    const proto = out && typeof out === 'object' && Object.getPrototypeOf(out)
    if (proto !== Object.prototype && proto !== Array.prototype) return out
    try {
      return copy(out, realm)
    } catch {
      return refuse('Unsupported result from ' + fn.name)
    }
  }
  return new Proxy(fn, {
    apply: (target, receiver, args) => own(() => Reflect.apply(target, receiver, args)),
    construct: (target, args, ctor) => own(() => Reflect.construct(target, args, ctor)),
  })
}

// A module from outside the repository always loads. Using a part of it that
// can't run here is what stops the call, so one function's import of node:fs
// says nothing about its neighbors.
function outside(label, parts, realm, refuse) {
  const ready = new Map()
  const whole = (part) =>
    refuse('Uses ' + (typeof part === 'string' ? part : '') + label + ', which ax does not run')
  const use = (key) => {
    if (key === 'default' && parts) return module
    if (!parts || typeof key !== 'string' || !Object.hasOwn(parts, key))
      return whole(typeof key === 'string' && key !== 'default' ? key + ' from ' : '')
    if (!ready.has(key)) {
      let part = parts[key]
      // Keep one identity for a class that is also a global.
      if (part === globalThis[key]) part = realm[key]
      else if (typeof part === 'function') part = native(part, realm, refuse)
      else if (part && typeof part === 'object') part = outside(label + '.' + key, part, realm, refuse)
      ready.set(key, part)
    }
    return ready.get(key)
  }
  // Older code calls the namespace itself, as in moment(), so make that a use too.
  const module = new Proxy(parts ? {} : function () {}, {
    // The compiled import checks this name before it hands over the module.
    get: (_, key) => (key === '__esModule' ? true : use(key)),
    apply: whole,
    construct: whole,
    has: whole,
    set: whole,
    ownKeys: whole,
    defineProperty: whole,
    deleteProperty: whole,
    getPrototypeOf: whole,
    getOwnPropertyDescriptor: whole,
  })
  return module
}

function start() {
  const ctx = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false },
    microtaskMode: 'afterEvaluate',
  })
  const realm = vm.runInContext('globalThis', ctx)
  const loaded = new Map()
  let blocked = ''
  const mark = (reason) => {
    blocked ||= reason
  }
  const refuse = (reason) => {
    mark(reason)
    throw Error(blocked)
  }
  installGlobals(realm, mark, refuse)
  const meta = outside('import.meta', {}, realm, refuse)
  const modules = new Map()
  // Resolving a relative path would put this machine's folder in the result.
  process.cwd = () => refuse('Depends on the working directory')
  function load(id) {
    if (loaded.has(id)) return loaded.get(id).exports
    const unit = units.get(id)
    const mod = { exports: new realm.Object() }
    loaded.set(id, mod)
    const local = (request) => {
      if (typeof request === 'string') {
        if (Object.hasOwn(unit.imports, request)) return load(unit.imports[request])
        if (isBuiltin(request) || unit.packages.includes(request)) {
          const parts = isBuiltin(request) && usable[request.replace(/^node:/, '')]?.()
          if (!modules.has(request)) modules.set(request, outside(request, parts, realm, refuse))
          return modules.get(request)
        }
      }
      const name = typeof request === 'string' ? ' ' + request.slice(0, 100) : ''
      return refuse('Unsupported or unresolved import' + name)
    }
    if (!scripts.has(id))
      scripts.set(
        id,
        new vm.Script('(function(exports,require,module,__import_meta){\n' + unit.code + '\n})', {
          filename: id,
        }),
      )
    scripts.get(id).runInContext(ctx)(mod.exports, local, mod, meta)
    return mod.exports
  }
  let exported
  try {
    exported = load(file)
  } catch (e) {
    throw blocked ? Error(blocked) : e
  }
  const fn = Object.hasOwn(exported, name) && exported[name]
  if (blocked) throw Error(blocked)
  if (typeof fn !== 'function') throw Error('Missing callable ' + name)
  if (Object.prototype.toString.call(fn) !== '[object Function]')
    throw Error('Unsupported async or generator')
  return (i) => {
    try {
      ctx.__entry = fn
      ctx.__args = copy(inputs[i], realm)
      const before = render(ctx.__args, realm)
      let out,
        threw = false
      try {
        out = call.runInContext(ctx, { timeout: 120 })
      } catch (e) {
        out = e
        threw = true
      }
      if (blocked) return bad(blocked)
      if (threw && out?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return bad('Execution timed out')
      if (threw && out?.name === 'ReferenceError')
        throw Error('Unresolved reference: ' + out.message)
      if (out && typeof out.then === 'function') {
        if (typeof out.catch === 'function') out.catch(() => {})
        throw Error('Unsupported asynchronous result')
      }
      const desc =
        threw && require('node:util').types.isNativeError(out)
          ? String(out.name) + '(' + JSON.stringify(String(out.message)) + ')'
          : render(out, realm)
      const after = render(ctx.__args, realm)
      const text = (threw ? 'throws ' : '') + desc + (before === after ? '' : ' · args → ' + after)
      return text.length > 8192 ? bad('Output too long') : { ok: true, text }
    } catch (e) {
      return bad(blocked || String(e).slice(0, 200))
    }
  }
}

// Leave time for the reverse pass and serialization before the 5 s process
// limit. Never continue after an interrupted call in a partially mutated realm.
function pass(order, deadline) {
  const rows = failed('Replay time budget exhausted')
  let run
  for (const i of order) {
    if (performance.now() > deadline) break
    run ??= start()
    rows[i] = run(i)
    if (!rows[i].ok) run = undefined
  }
  return rows
}

// JSON probes are trees, so duplicate branches must replay as separate values.
// Only structuredClone within a target call preserves object identity.
function copy(v, realm, depth = 0, seen) {
  if (depth > 30) throw Error('Deep or cyclic input')
  if (v === null || typeof v !== 'object') return v
  if (seen?.has(v)) return seen.get(v)
  const array = Array.isArray(v)
  if (!array && Object.getPrototypeOf(v) !== Object.prototype) throw Error('Unsupported input')
  const out = array ? new realm.Array(v.length) : new realm.Object()
  seen?.set(v, out)
  for (const k of Object.keys(v))
    Object.defineProperty(out, k, {
      value: copy(v[k], realm, depth + 1, seen),
      configurable: true,
      writable: true,
      enumerable: true,
    })
  return out
}

// Use a lossless subset of JS display syntax. Refuse opaque return values.
function render(value, realm) {
  let remaining = 8192
  function show(v, depth) {
    if (--remaining < 0 || depth > 30) throw Error('Oversized or cyclic observation')
    if (typeof v === 'string') {
      remaining -= v.length
      if (remaining < 0) throw Error('String too long')
      return JSON.stringify(v)
    }
    if (v === null || ['number', 'boolean', 'undefined'].includes(typeof v))
      return Object.is(v, -0) ? '-0' : String(v)
    if (typeof v !== 'object') throw Error('Unsupported result type')
    const array = Array.isArray(v)
    if (!array && Object.getPrototypeOf(v) !== realm.Object.prototype)
      throw Error('Unsupported result object')
    const keys = Reflect.ownKeys(v)
    if (array && (keys.length !== v.length + 1 || keys.at(-1) !== 'length'))
      throw Error('Non-dense array')
    const parts = []
    for (const k of keys) {
      if (array && k === 'length') continue
      const d = Object.getOwnPropertyDescriptor(v, k)
      if (typeof k !== 'string' || !d.enumerable || !Object.hasOwn(d, 'value'))
        throw Error('Unsupported property')
      parts.push((array ? '' : JSON.stringify(k) + ': ') + show(d.value, depth + 1))
    }
    return array ? '[' + parts.join(', ') + ']' : '{' + parts.join(', ') + '}'
  }
  return show(value, 0)
}

try {
  const order = inputs.map((_, i) => i)
  const started = performance.now()
  const a = pass(order, started + 1900)
  // A failed observation is already inconclusive. A second timeout would
  // waste the time needed to establish repeatability of the usable inputs.
  const b = pass(order.filter((i) => a[i].ok).reverse(), started + 3900)
  process.stdout.write(
    JSON.stringify(
      a.map((x, i) => {
        if (!x.ok) return x
        if (!b[i].ok) return b[i]
        return x.ok === b[i].ok && x.text === b[i].text ? x : bad('Unstable across runs')
      }),
    ),
  )
} catch (e) {
  process.stdout.write(JSON.stringify(failed('Module load error: ' + String(e).slice(0, 180))))
}
