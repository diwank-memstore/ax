// Count two swapped letters as one slip, so mian is as close to main as man is.
function distance(a: string, b: string) {
  let before: number[] = []
  let row = [...Array(b.length + 1).keys()]
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return row[b.length]
}

// Suggest nothing if nothing is close. A wrong guess costs another failed run.
export function nearest(typed: string, names: string[]) {
  const close = names
    .map((name) => ({ name, d: distance(typed, name) }))
    .filter(
      ({ name, d }) =>
        d <= Math.max(1, Math.floor(typed.length / 4)) || (typed.length > 2 && name.startsWith(typed)),
    )
  return close.sort((a, b) => a.d - b.d)[0]?.name
}
