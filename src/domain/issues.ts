/** Where an issue lies, and of what kind it is. */
interface Issue {
  code: string
  path?: PropertyKey[]
}

/** Which values a list of issues leaves to read. */
export interface Reading {
  /** Whether no issue lies on the value at the path, or on one containing it. */
  isReadable: (...path: PropertyKey[]) => boolean
  /** Whether no issue lies inside the value at the path either. */
  isWhole: (...path: PropertyKey[]) => boolean
}

const isPrefix = (prefix: PropertyKey[], path: PropertyKey[]): boolean => prefix.every((key, i) => key === path[i])

/** The shape issues among the issues: neither a criterion's nor an unknown key's, which leaves the rest intact. */
export const shapeIssuesOf = (issues: Issue[]): Issue[] =>
  issues.filter(({ code }) => code !== 'custom' && code !== 'unrecognized_keys')

/**
 * Which values the issues leave to read. Over the shape issues, that is what a criterion may read; over every issue, a
 * value is whole while it has no issues of its own, criteria's included, as a check that leaves out such a value asks.
 */
export const readingOf = (issues: Issue[]): Reading => {
  const isReadable = (...path: PropertyKey[]): boolean => !issues.some(({ path: at = [] }) => isPrefix(at, path))
  return {
    isReadable,
    isWhole: (...path) => isReadable(...path) && !issues.some(({ path: at = [] }) => isPrefix(path, at))
  }
}
