import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { withPackages } from '../src/compiler.ts'
import { price, repo, shop } from './repo.ts'

const root = resolve(import.meta.dirname, '..')
function read(path: string) {
  assert.ok(existsSync(join(root, path)), 'Missing ' + path)
  return readFileSync(join(root, path), 'utf8')
}

test('Each standalone skill ships the MIT license declared by both plugins', () => {
  const license = read('LICENSE')
  assert.match(license, /^MIT License\n/)
  for (const file of ['plugin.json', '.claude-plugin/plugin.json', 'package.json'])
    assert.equal(JSON.parse(read(file)).license, 'MIT', file)
  for (const name of ['ax', 'slim'])
    assert.equal(read('skills/' + name + '/LICENSE'), license)
})

test('Both marketplaces install the standalone skills and the same version of jibe', () => {
  const claude = JSON.parse(read('.claude-plugin/marketplace.json'))
  const codex = JSON.parse(read('.agents/plugins/marketplace.json'))
  const plugin = JSON.parse(read('plugin.json'))
  const other = JSON.parse(read('.claude-plugin/plugin.json'))
  assert.equal(other.version, plugin.version)
  for (const [market, manifest, path] of [
    [claude, other, claude.plugins[0].source],
    [codex, plugin, codex.plugins[0].source.path],
  ]) {
    assert.equal(market.plugins[0].name, manifest.name)
    assert.equal(manifest.name + '@' + market.name, 'ax@agent-experience')
    for (const name of ['ax', 'slim']) {
      const skill = join(path, 'skills', name, 'SKILL.md')
      assert.equal(resolve(root, skill), join(root, 'skills', name, 'SKILL.md'))
      assert.ok(read(skill).startsWith('---\nname: ' + name + '\ndescription: '))
    }
  }
})

function install(cwd: string) {
  // Keep the plugin outside the checkout and out of reach of our node_modules.
  const plugin = join(dirname(cwd), 'plugin cache')
  for (const path of ['bin', 'src', 'package.json'])
    cpSync(join(root, path), join(plugin, path), { recursive: true })
  return plugin
}
function installed(cwd: string) {
  const plugin = install(cwd)
  return (args: string[], input = '', exit = 0) => {
    const cmd = [join(plugin, 'bin/jibe'), ...args, '--json']
    const r = spawnSync(process.execPath, cmd, { cwd, input, encoding: 'utf8' })
    assert.equal(r.status, exit, (r.stderr || r.stdout).replaceAll(plugin, '<plugin>'))
    return JSON.parse(r.stdout)
  }
}

test('The bundled slim preview runs in the target checkout without npm install', (t) => {
  const { cwd, put } = repo(t, { 'page.js': 'old\n' })
  put('page.js', 'throw Error("not executed")\n')
  put('.hidden', 'local only\n')
  const input = 'Change the page title.'
  const result = installed(cwd)(['slim', 'HEAD', '--goal', '-'], input)
  assert.equal(result.goal, input)
  assert.deepEqual(result.included, ['page.js'])
  assert.deepEqual(result.untracked, ['.hidden'])
  assert.equal(result.stats.calls, 0)
})

test('The plugin can compare a probe and tests, and reports any decision it cannot replay', (t) => {
  const { cwd, put } = repo(t, shop)
  const run = installed(cwd)
  put('src/price.ts', price(2))
  const probe = "import { price } from './src/price.ts'\nconsole.log(price(1))"
  const result = run(['try', 'HEAD'], probe)
  assert.equal(result.before.out.trim(), '2')
  assert.equal(result.after.out.trim(), '3')
  assert.equal(run(['test', 'HEAD']).summary.passing, 1)

  // Even if the probe succeeds, a missing compiler leaves the decision open.
  put('src/price.decisions.mdx', [
    '## Price', '- By Owner', '- Source Review', '- On 2026-01-01',
    '```decision', 'src/price.ts#price(1)', 'returns 2', '```',
  ].join('\n'))
  const partial = run(['try', 'HEAD'], probe, 3)
  assert.equal(partial.verdict, 'different')
  assert.match(partial.decisions.unchecked[0].got, /full jibe CLI/)
})

test('A command that needs the full CLI says so when the plugin runs it', async (t) => {
  const { cwd, put } = repo(t, shop)
  const jibe = join(install(cwd), 'bin/jibe')
  put('SPEC.mdx', '# Prices\n\nOne costs two.\n')
  put('SPEC.md', '<!-- spec:reviewed -->\n### `price`\n\nOne.\n\n- Anchor `a.ts#b`\n- Check `a.test.ts` · `b`\n')
  put('spec.lock', 'price\n')
  for (const cmd of ['view', 'bootstrap', 'verify']) {
    const r = spawnSync(process.execPath, [jibe, cmd], { cwd, encoding: 'utf8' })
    assert.equal(r.status, 2, cmd)
    assert.equal(r.stdout, '', cmd)
    assert.match(r.stderr, /^.*needs .*\. Use the full jibe CLI\. See https:.*install-the-cli\n$/, cmd)
  }
  // Only a missing package means that. A missing file of our own is a bug.
  const load = (name: string) => () => import(name)
  await assert.rejects(withPackages('jibe view', load('no-such-package')), /full jibe CLI/)
  await assert.rejects(withPackages('jibe view', load('./no-such-file.ts')), { code: 'ERR_MODULE_NOT_FOUND' })
})
