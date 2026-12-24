export type Mark = 'X' | 'O'
export type Result = Mark | 'draw'

// X and O stay with their players through the whole session.
export function nextStarter(opener: Mark, result: Result): Mark {
  if (result === 'draw') return opener === 'X' ? 'O' : 'X'
  return result === 'X' ? 'O' : 'X'
}
