import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
// Jede Auslieferung bekommt eine eigene Build-Nummer. Das Spiel fragt /version.json ab und lÃ¤dt neu, wenn sie sich Ã¤ndert (siehe src/updater.ts).
const BUILD_ID = Date.now().toString(36)
const versionFile = (): Plugin => ({
  name: 'km-version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID, version: pkg.version }) }) },
})
export default defineConfig({
  plugins: [vue(), versionFile()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
})
