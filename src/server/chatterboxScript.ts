/** GET /chatterbox.js: starts browser error capture (see chatterbox.ts). */

import { defineEventHandler } from 'h3'
import { browserScript } from './chatterbox.ts'

export default defineEventHandler(
  () =>
    new Response(browserScript(), {
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        // Short: a new key or release should reach pages soon.
        'Cache-Control': 'public, max-age=300',
      },
    }),
)
