export const usable = (p: string) =>
  /\.(?:[mc]?[jt]sx?|mdx?)$/i.test(p) &&
  !/(^|\/)(node_modules|dist|build|coverage|vendor|\.git|\.ax)\//.test(p)
export function testPath(p: string) {
  return /(^|\/)(?:tests?|__tests__|specs?)\/|\.(?:test|spec)\.[mc]?[jt]sx?$/i.test(p)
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
