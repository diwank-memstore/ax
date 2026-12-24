import { createInterface } from 'node:readline'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { move, render, start } from './game.ts'
import { nextStarter, type Mark } from './rules.ts'
import { examples, readSpec, type Policy } from './spec.ts'

const { values: flags } = parseArgs({
  options: {
    choose: { type: 'boolean' },
    save: { type: 'string' },
    rules: { type: 'string' },
    help: { type: 'boolean' },
  },
})
const help = `Two players share this terminal and keep their marks.
  node play.ts                         Play the example house rules
  node play.ts --choose                Decide the rule for this session
  node play.ts --choose --save my.md   Also save a new Markdown file
  node play.ts --rules my.md           Use previously agreed examples
`
const color = Boolean(process.stdout.isTTY && !process.env.NO_COLOR)
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
const lines = rl[Symbol.asyncIterator]()
const stop = Symbol('stop')

async function ask(prompt: string, options?: string[]) {
  while (true) {
    process.stdout.write(prompt + '  › ')
    const line = await lines.next()
    if (line.done) throw stop
    const value = line.value.trim().toUpperCase()
    if (!process.stdin.isTTY) console.log(value)
    if (value === 'Q') throw stop
    if (!options || options.includes(value)) return value
    console.log('Choose ' + options.join(' or ') + ', or q to quit.')
  }
}

async function choose(): Promise<Policy> {
  console.log('\nHouse rules   /   Who opens a rematch?')
  console.log('We are considering three rules. All switch the opener when the opener wins.')
  const reply = await ask('X opened. O won. Who opens next? [X/O]', ['X', 'O'])
  let title: string
  let rule: Policy
  if (reply === 'O') {
    title = 'Alternate starters after every round.'
    rule = (first) => (first === 'X' ? 'O' : 'X')
  } else {
    const draw = await ask('X opened. The game ended in a draw. Who opens next? [X/O]', ['X', 'O'])
    if (draw === 'O') {
      title = 'The loser opens. After a draw, switch starters.'
      rule = (first, result) => ((result === 'draw' ? first : result) === 'X' ? 'O' : 'X')
    } else {
      title = 'The loser opens. After a draw, keep the same starter.'
      rule = (first, result) => (result === 'draw' ? first : result === 'X' ? 'O' : 'X')
    }
  }
  // The questions narrow the choices. Only the final confirmation authorizes a rule.
  console.log('\nProposed rule   /   ' + title)
  console.log('Starter     X wins     O wins     Draw')
  for (const first of ['X', 'O'] as const)
    console.log(
      '   ' +
        first +
        '          ' +
        rule(first, 'X') +
        '          ' +
        rule(first, 'O') +
        '         ' +
        rule(first, 'draw'),
    )
  const message = 'Use all six cases' + (flags.save ? ' and save to ' + flags.save : '') + '? [y/n]'
  if ((await ask(message, ['Y', 'N'])) !== 'Y') {
    console.log('No rule adopted. Nothing saved.')
    throw stop
  }
  const markdown =
    '# Our rematch rule\n\n' +
    title +
    '\n\nEach call gives the opener and result, followed by the next opener.\n\n```ts\n' +
    examples(rule) +
    '\n```\n'
  if (flags.save) {
    writeFileSync(flags.save, markdown, { flag: 'wx' })
    console.log('Saved ' + flags.save)
  }
  return readSpec(markdown)
}

async function play() {
  if (flags.help) return console.log(help)
  if ((flags.choose && flags.rules) || (flags.save && !flags.choose))
    throw Error('Choose one rule source. Use --save only with --choose.\n' + help)
  console.log('\n  TIC TAC TOE    /    two players')
  console.log('  Take turns choosing squares 1–9. Enter q to quit.')
  let rule: Policy = nextStarter
  if (flags.choose) rule = await choose()
  else if (flags.rules) {
    rule = readSpec(readFileSync(flags.rules, 'utf8'))
    console.log('  Using ' + flags.rules)
  } else console.log('  Loser opens next. After a draw, switch starters.')
  let first: Mark = 'X'
  const score = { X: 0, O: 0, draw: 0 }
  const tally = () => 'X ' + score.X + '   O ' + score.O + '   Draws ' + score.draw
  for (let number = 1; ; number++) {
    let r = start(first)
    console.log('\nRound ' + number + '   /   ' + first + ' opens   /   ' + tally())
    while (true) {
      console.log('\n' + render(r, color) + '\n')
      if (r.result) break
      const input = await ask(r.turn + ' to play')
      try {
        r = move(r, input)
      } catch (e) {
        console.log((e as Error).message + ' ' + r.turn + ' tries again.')
      }
    }
    score[r.result]++
    console.log((r.result === 'draw' ? 'Draw.' : r.result + ' wins!') + '   /   ' + tally())
    first = rule(r.opener, r.result)
    const again = await ask('Rematch? ' + first + ' opens [y/n]', ['Y', 'N', 'YES', 'NO'])
    if (again.startsWith('N')) break
  }
}
try {
  await play()
} catch (e) {
  if (e === stop) console.log('\nGame closed.')
  else {
    const msg =
      (e as NodeJS.ErrnoException).code === 'EEXIST'
        ? 'That rules file already exists. Choose a new name or load it with --rules.'
        : (e as Error).message
    console.error(msg)
    process.exitCode = 1
  }
} finally {
  rl.close()
}
