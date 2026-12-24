import test from 'node:test'
import assert from 'node:assert/strict'
import { start, move, type Round } from '../game.ts'

test('A rejected move costs no turn', () => {
  const r = move(start(), '5')
  for (const s of ['5', '1.5', '-1', '10', '0', '', 'one', '2x']) assert.throws(() => move(r, s))
  assert.equal(r.turn, 'O')
  assert.equal(r.board.filter(Boolean).length, 1)
  assert.equal(move(r, ' 2 ').board[1], 'O')
})

test('A win on the last square takes precedence over a draw', () => {
  const r = [...'123546879'].reduce(move, start())
  assert.equal(r.result, 'draw')
  const full = [...'123465879'].reduce(move, start())
  assert.equal(full.result, 'X')
  assert.throws(() => move(full, '1'), /over/)
})

test('Every legal game stops at its first win or a full board, with either opener', () => {
  // Independent check with bit masks. Visit every move order, including transpositions.
  const wins = [7, 56, 448, 73, 146, 292, 273, 84]
  const visit = (r: Round, x: number, o: number, left: number): number => {
    const prev = left % 2 === 0 ? r.opener : r.opener === 'X' ? 'O' : 'X'
    const marks = prev === 'X' ? x : o
    const result = wins.some((m) => (marks & m) === m) ? prev : left === 0 ? 'draw' : null
    if (r.result !== result) assert.fail(JSON.stringify(r))
    if (result) return 1
    const who = prev === 'X' ? 'O' : 'X'
    if (r.turn !== who) assert.fail('Turn did not alternate')
    let count = 0
    for (let i = 0; i < 9; i++) {
      const b = 1 << i
      if ((x | o) & b) continue
      const next = move(r, String(i + 1))
      if (next.board[i] !== who) assert.fail('Wrong mark')
      count += visit(next, who === 'X' ? x | b : x, who === 'O' ? o | b : o, left - 1)
    }
    return count
  }
  for (const first of ['X', 'O'] as const) assert.equal(visit(start(first), 0, 0, 9), 255168)
})
