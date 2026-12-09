/**
 * TanStack Start setup: CSRF protection for server functions, and error
 * reporting for them.
 *
 * Without this file Start applies the same CSRF check by default; having
 * the file replaces that default, so it is listed here explicitly.
 *
 * A server function that throws is caught by Start and turned into an
 * error response (or the error page, during SSR), so it never reaches
 * Nitro's error hook in chatterboxPlugin.ts. This middleware logs it on the
 * way out, with its stack, unless traced() already logged it.
 */

import { isNotFound, isRedirect } from '@tanstack/react-router'
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { log, wasLogged } from './server/log.ts'

const reportErrors = createMiddleware({ type: 'function' }).server(async ({ next, serverFnMeta }) => {
  try {
    return await next()
  } catch (error) {
    // redirect() and notFound() are thrown on purpose.
    if (!isRedirect(error) && !isNotFound(error) && !wasLogged(error))
      log('error', 'SERVER-FN-FAILED', `${serverFnMeta.name} failed: ${(error as Error)?.message ?? error}`, {
        data: { fn: serverFnMeta.name, file: serverFnMeta.filename },
        error,
      })
    throw error
  }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })],
  functionMiddleware: [reportErrors],
}))
