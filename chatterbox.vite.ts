/**
 * Source maps for Chatterbox, kept off the public web.
 *
 * The client build writes a .map next to each JS chunk. Served publicly,
 * they would hand anyone the original source; not written at all, a
 * browser error points into minified code. So this turns them on in
 * 'hidden' mode (no sourceMappingURL comment in the JS) and moves them out
 * of the build into .sourcemaps/ before Nitro lists its public files.
 * The server uploads them to Chatterbox when it boots (see
 * src/server/chatterbox.ts), under this build's release.
 *
 * It also turns on maps for the SSR build. Those never leave the server:
 * Nitro chains them into its own output maps, which node
 * --enable-source-maps reads so server stack traces name src/*.ts files.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

export const SOURCEMAP_DIR = '.sourcemaps'

export function hiddenSourceMaps(): Plugin {
  return {
    name: 'chatterbox-hidden-sourcemaps',
    apply: 'build',
    config: () => ({
      environments: {
        client: { build: { sourcemap: 'hidden' } },
        ssr: { build: { sourcemap: true } },
      },
    }),
    buildStart() {
      if (this.environment?.name !== 'client') return
      rmSync(SOURCEMAP_DIR, { recursive: true, force: true })
      // Always there, even empty: the Dockerfile copies it.
      mkdirSync(SOURCEMAP_DIR, { recursive: true })
    },
    // Nitro bundles the SSR build's output again into .output/server, but
    // doesn't read the maps beside those files, so the final maps would
    // stop at the intermediate chunks. Handing each chunk over with its
    // map lets the bundler chain them back to src/.
    load(id) {
      if (!id.includes('/.nitro/vite/services/') || !id.endsWith('.js'))
        return null
      if (!existsSync(`${id}.map`)) return null
      return {
        code: readFileSync(id, 'utf8'),
        map: readFileSync(`${id}.map`, 'utf8'),
      }
    },
    generateBundle(_options, bundle) {
      if (this.environment?.name !== 'client') return
      for (const [name, file] of Object.entries(bundle)) {
        if (!name.endsWith('.map') || file.type !== 'asset') continue
        const out = join(SOURCEMAP_DIR, name)
        mkdirSync(dirname(out), { recursive: true })
        writeFileSync(out, file.source)
        delete bundle[name]
      }
    },
  }
}
