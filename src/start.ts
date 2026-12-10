import { createMiddleware, createStart } from '@tanstack/react-start'

/** Logs a server function's error with its cause, which the error page leaves out, such as why a query failed. */
const logError = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    console.error(error)
    throw error
  }
})

export const startInstance = createStart(() => ({ functionMiddleware: [logError] }))
