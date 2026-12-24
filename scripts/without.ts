/** The lines of one list missing from the other, each line counted as often as it appears. */
export const without = (lines: string[], removed: string[]): string[] => {
  const rest = [...removed]
  return lines.filter(line => {
    const i = rest.indexOf(line)
    if (i === -1) return true
    rest.splice(i, 1)
    return false
  })
}
