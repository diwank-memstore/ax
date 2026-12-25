export const usable = (p: string) =>
  /\.(?:[mc]?[jt]sx?|mdx?)$/i.test(p) &&
  !/(^|\/)(node_modules|dist|build|coverage|vendor|\.git|\.jibe)\//.test(p)
export function testPath(p: string) {
  return /(^|\/)(?:tests?|__tests__|specs?)\/|\.(?:test|spec)\.[mc]?[jt]sx?$/i.test(p)
}
// Tests supply inputs and prose has no behavior, so neither needs a comparison.
export function comparable(p: string) {
  return !(testPath(p) || /\.(?:mdx?|txt|rst|adoc)$/i.test(p))
}
export function production(p: string) {
  return (
    usable(p) &&
    /\.[mc]?tsx?$/i.test(p) &&
    !testPath(p) &&
    !/(^|\/)(?:__fixtures__|fixtures|benchmarks?|e2e|docs|examples|scripts)\/|\.d\.[cm]?ts$|\.config\./i.test(
      p,
    )
  )
}
