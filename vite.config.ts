import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig(({ mode }) => ({
  server: {
    port: 3000
  },
  resolve: {
    tsconfigPaths: true
  },
  plugins: [
    tanstackStart(),
    // react's vite plugin must come after start's vite plugin
    viteReact(),
    tailwindcss(),
    // Its options live in project.inlang/paraglide.config.ts.
    paraglideVitePlugin({ project: './project.inlang' }),
    // `pnpm dev:xr` serves over HTTPS with a self-signed certificate, as WebXR needs a secure context on the headset.
    ...(mode === 'xr' ? [basicSsl()] : [])
  ]
}))
