/**
 * Nitro plugin: reports errors nothing else caught, and ships this build's
 * source maps to Chatterbox shortly after boot.
 *
 * Nitro's "error" hook sees errors thrown from any route or middleware, and
 * also the process-level unhandledRejection and uncaughtException. Code that
 * catches and logs its own errors (traced() does) needs none of this; this
 * is the net under it.
 */

import { definePlugin } from 'nitro'
import { rejectMalformedPaths } from './badPath.ts'
import { uploadSourceMaps } from './chatterbox.ts'
import { flushLogs, log, wasLogged } from './log.ts'

export default definePlugin((nitroApp) => {
  // Before anything else sees the request: see badPath.ts. Plugins run
  // before the server reads nitroApp.fetch, so this wrapper is what it serves.
  nitroApp.fetch = rejectMalformedPaths(nitroApp.fetch)

  nitroApp.hooks.hook('error', (error, { event, tags }) => {
    const e = error as Error & { status?: number; statusCode?: number }
    // 4xx answers (not found, unauthorised) are not bugs.
    const status = e.status ?? e.statusCode
    if (status && status < 500) return
    let path: string | undefined
    try {
      path = event ? new URL(event.req.url).pathname : undefined
    } catch {}
    // A plain throw reaches here wrapped in a 500 HTTPError; the original
    // (with the useful stack) is its cause.
    const original = e.cause instanceof Error ? e.cause : e
    if (wasLogged(original)) return
    log('error', 'UNHANDLED-ERROR', `unhandled: ${original.message}`, { data: { path, tags }, error: original })
    if (tags?.includes('uncaughtException')) void flushLogs()
  })

  setTimeout(() => void uploadSourceMaps(), 10_000).unref?.()
  nitroApp.hooks.hook('close', () => flushLogs())
})
