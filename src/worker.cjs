'use strict'
const vm = require('node:vm')
const { file, name, inputs, units } = require('node:v8').deserialize(require('node:fs').readFileSync(0))
const bad = (text) => ({ ok: false, text })
const failed = (reason) => inputs.map(() => bad(reason))
const call = new vm.Script('Reflect.apply(__entry,undefined,__args)')
const scripts = new Map()

function pass(reverse) {
  const ctx = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false },
    microtaskMode: 'afterEvaluate',
  })
  const realm = vm.runInContext('({Array,Object})', ctx)
  const loaded = new Map()
  let blocked = ''
  function load(id) {
    if (loaded.has(id)) return loaded.get(id).exports
    const unit = units.get(id)
    const mod = { exports: new realm.Object() }
    loaded.set(id, mod)
    const local = (request) => {
      if (typeof request !== 'string' || !Object.hasOwn(unit.imports, request)) {
        blocked = 'Unsupported or unresolved import'
        if (typeof request === 'string') blocked += ' ' + request.slice(0, 100)
        throw Error(blocked)
      }
      return load(unit.imports[request])
    }
    if (!scripts.has(id))
      scripts.set(
        id,
        new vm.Script('(function(exports,require,module){\n' + unit.code + '\n})', { filename: id }),
      )
    scripts.get(id).runInContext(ctx)(mod.exports, local, mod)
    return mod.exports
  }
  const exported = load(file)
  const fn = Object.hasOwn(exported, name) && exported[name]
  if (typeof fn !== 'function') return failed('Missing callable ' + name)
  if (Object.prototype.toString.call(fn) !== '[object Function]')
    return failed('Unsupported async or generator')
  if (blocked) return failed(blocked)
  const rows = []
  const order = inputs.map((_, i) => i)
  if (reverse) order.reverse()
  for (const i of order) {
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
      if (blocked) return failed(blocked)
      if (threw && out?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return failed('Execution timed out')
      if (threw && out?.name === 'ReferenceError') throw Error('Unresolved reference: ' + out.message)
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
      rows[i] = text.length > 8192 ? bad('Output too long') : { ok: true, text }
    } catch (e) {
      rows[i] = bad(String(e).slice(0, 200))
    }
  }
  return rows
}

// Recreate plain data in the target realm, so e.g. instanceof Array behaves normally.
function copy(v, realm, depth = 0) {
  if (depth > 30) throw Error('Deep or cyclic input')
  if (v === null || typeof v !== 'object') return v
  const array = Array.isArray(v)
  if (!array && Object.getPrototypeOf(v) !== Object.prototype) throw Error('Unsupported input')
  const out = array ? new realm.Array(v.length) : new realm.Object()
  for (const k of Object.keys(v))
    Object.defineProperty(out, k, {
      value: copy(v[k], realm, depth + 1),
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
  const a = pass(false),
    b = pass(true)
  process.stdout.write(
    JSON.stringify(
      a.map((x, i) => (x.ok === b[i].ok && x.text === b[i].text ? x : bad('Unstable across runs'))),
    ),
  )
} catch (e) {
  process.stdout.write(JSON.stringify(failed('Module load error: ' + String(e).slice(0, 180))))
}
