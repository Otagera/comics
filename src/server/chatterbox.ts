/**
 * Error tracking with Chatterbox, beyond plain logs (those are in log.ts).
 *
 *  - browserScript() is what /chatterbox.js serves: it loads Chatterbox's
 *    browser capture with this app's browser key and release, so errors in
 *    the page reach Chatterbox too. The key is public by design (it can only
 *    send errors, and only from origins listed in Chatterbox), but it is
 *    read at runtime so it lives with the other env settings.
 *  - uploadSourceMaps() sends .sourcemaps/ (see chatterbox.vite.ts) once
 *    per release, at boot, so browser stack traces read as original source.
 *
 * Like log.ts: node builtins only, and best-effort. Nothing here throws.
 */

import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { chatterbox, log } from './log.ts'

const BROWSER_KEY = process.env.CS_CHATTERBOX_BROWSER_KEY?.trim()
const MAP_DIR = join(process.cwd(), '.sourcemaps')

export function browserScript(): string {
  if (!BROWSER_KEY) return '// Browser error capture is off: CS_CHATTERBOX_BROWSER_KEY is not set.\n'
  const config = JSON.stringify({ key: BROWSER_KEY, release: chatterbox.release, endpoint: chatterbox.url })
  return `(function(){var c=${config};var s=document.createElement("script");s.src=c.endpoint+"/sdk/browser.js";s.async=true;s.onload=function(){window.Chatterbox&&window.Chatterbox.init(c)};document.head.appendChild(s)})();\n`
}

async function findMaps(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await findMaps(path)))
    else if (entry.name.endsWith('.js.map')) out.push(path)
  }
  return out
}

export async function uploadSourceMaps(): Promise<void> {
  const { url, appName, secret, release, enabled } = chatterbox
  if (!enabled || !release) return
  // No folder means a dev server or an older image: nothing to send.
  const maps = await findMaps(MAP_DIR).catch(() => [] as string[])
  if (!maps.length) return

  const headers = { appName, Authorization: `Bearer ${secret}` }
  try {
    // A restart of the same build finds its release already there.
    const listed = await fetch(`${url}/api/sourcemaps`, { headers, signal: AbortSignal.timeout(10_000) })
    if (listed.ok) {
      const { releases } = (await listed.json()) as { releases?: { release: string; files: string[] }[] }
      const have = releases?.find((r) => r.release === release)
      if (have && have.files.length >= maps.length) return
    }

    for (const path of maps) {
      // The map for assets/index-3f9a.js is .sourcemaps/assets/index-3f9a.js.map.
      const file = relative(MAP_DIR, path).split(sep).join('/').replace(/\.map$/, '')
      const res = await fetch(
        `${url}/api/sourcemaps?release=${encodeURIComponent(release)}&file=${encodeURIComponent(file)}`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/octet-stream' },
          body: new Uint8Array(await readFile(path)),
          signal: AbortSignal.timeout(30_000),
        },
      )
      if (!res.ok) throw new Error(`${file}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    }
    log('info', 'SOURCEMAPS-UPLOADED', `source maps uploaded for ${release}`, {
      data: { release, files: maps.length },
    })
  } catch (error) {
    // Warn, not error: a missing map costs readable stacks, nothing else.
    log('warn', 'SOURCEMAPS-UPLOAD-FAILED', `source map upload failed: ${(error as Error).message}`, {
      data: { release },
      error,
    })
  }
}
