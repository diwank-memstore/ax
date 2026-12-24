import type { Mark, Result } from './rules.ts'

export type Round = {
  opener: Mark
  turn: Mark
  board: (Mark | null)[]
  result: Result | null
}
export function start(opener: Mark = 'X'): Round {
  return { opener, turn: opener, board: Array(9).fill(null), result: null }
}

const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]

// Reject invalid input without advancing the turn or modifying the board.
export function move(r: Round, input: string): Round {
  if (r.result) throw Error('This round is over.')
  const s = input.trim()
  if (!/^[1-9]$/.test(s)) throw Error('Pick a number from 1 to 9.')
  const index = Number(s) - 1
  if (r.board[index]) throw Error('That square is taken.')
  const board = r.board.slice()
  board[index] = r.turn
  const won = lines.some((line) => line.every((i) => board[i] === r.turn))
  const result = won ? r.turn : board.every(Boolean) ? 'draw' : null
  return { opener: r.opener, board, result, turn: result ? r.turn : r.turn === 'X' ? 'O' : 'X' }
}

export function render(r: Round, color = false) {
  const cells = r.board.map((m, i) => {
    const label = m ?? String(i + 1)
    if (!color) return label
    const style = m === 'X' ? '1;36' : m === 'O' ? '1;33' : '2'
    return '\x1b[' + style + 'm' + label + '\x1b[0m'
  })
  return [0, 3, 6].map((i) => '   ' + cells.slice(i, i + 3).join(' │ ')).join('\n  ───┼───┼───\n')
}
