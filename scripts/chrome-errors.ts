/** How `openChrome` notices the first error of a page, uncaught or logged. */

/**
 * A script for a page that keeps its first error. React reports a failed hydration as an uncaught error and draws the
 * page anew, but only logs what may leave a part of the page empty, such as a root unmounted while it renders.
 */
export const catchingFirstError = `{
  addEventListener('error', ({ message }) => { window.firstError ??= 'threw: ' + message })
  const { error } = console
  console.error = (...parts) => {
    window.firstError ??= 'logged: ' + parts.map(String).join(' ')
    error(...parts)
  }
}`

/** An expression for what that script kept, such as `threw: Uncaught Error: Hydration failed`, or `undefined`. */
export const firstErrorExpression = 'window.firstError'
