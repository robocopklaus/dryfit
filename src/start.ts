import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'

/**
 * Rejects a server function call from another site. Start applies this middleware itself only when there is no start
 * instance, so this one has to name it.
 */
const csrfMiddleware = createCsrfMiddleware({ filter: ctx => ctx.handlerType === 'serverFn' })

/** Logs a server function's error with its cause, which the error page leaves out, such as why a query failed. */
const logError = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    console.error(error)
    throw error
  }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware],
  functionMiddleware: [logError]
}))
