import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'

/**
 * Rejects a server function call from another origin. Start applies such a middleware itself only when the app has no
 * start instance, so `startInstance` lists it.
 */
const rejectCrossOriginCall = createCsrfMiddleware({ filter: ctx => ctx.handlerType === 'serverFn' })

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
  requestMiddleware: [rejectCrossOriginCall],
  functionMiddleware: [logError]
}))
