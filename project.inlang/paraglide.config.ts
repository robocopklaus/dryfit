// Read by the Vite plugin and by `paraglide-js compile`, which `prepare` runs, so both write `src/paraglide` alike.
import { defineConfig } from '@inlang/paraglide-js'

export default defineConfig({
  outdir: './src/paraglide',
  // The layout `vite dev` writes, so that a `vite build` while it runs leaves `src/paraglide` as the dev server reads it.
  outputStructure: 'locale-modules',
  // Naming a layout turns off the types the plugin emits by default, which `tsc` needs.
  emitTsDeclarations: true,
  strategy: ['cookie', 'preferredLanguage', 'baseLocale']
})
