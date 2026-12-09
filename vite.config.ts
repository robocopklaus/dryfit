import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'

export default defineConfig({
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
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      // The layout `vite dev` writes, so that a `vite build` while it runs leaves `src/paraglide` as the dev server reads it.
      outputStructure: 'locale-modules',
      // Naming a layout turns off the types the plugin emits by default, which `tsc` needs.
      emitTsDeclarations: true,
      strategy: ['cookie', 'preferredLanguage', 'baseLocale']
    })
  ]
})
