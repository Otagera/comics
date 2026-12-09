import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'
import { hiddenSourceMaps } from './chatterbox.vite.ts'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    nitro({
      // Server source maps: with node --enable-source-maps (see Dockerfile),
      // server stack traces name src/server/*.ts, not hashed bundle chunks.
      sourcemap: true,
      // Reports unhandled errors and uploads browser source maps at boot.
      plugins: [fileURLToPath(new URL('./src/server/chatterboxPlugin.ts', import.meta.url))],
      rollupConfig: { external: [/^@sentry\//] },
      // Cover thumbnails are written at runtime onto the Hetzner volume, so
      // they cannot be build-time public assets; this serves them from disk.
      handlers: [
        // Middleware runs ahead of every route -- pages, server functions and
        // covers alike -- so auth cannot be bypassed by hitting an asset.
        {
          middleware: true,
          handler: fileURLToPath(new URL('./src/server/authHandler.ts', import.meta.url)),
        },
        {
          route: '/chatterbox.js',
          handler: fileURLToPath(new URL('./src/server/chatterboxScript.ts', import.meta.url)),
        },
        {
          route: '/covers/**',
          handler: fileURLToPath(new URL('./src/server/coverHandler.ts', import.meta.url)),
        },
      ],
    }),
    hiddenSourceMaps(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
