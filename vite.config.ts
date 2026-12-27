import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { newsPage } from './scripts/news-page'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
// Jede Auslieferung bekommt eine eigene Build-Nummer. Das Spiel fragt /version.json ab und lÃ¤dt neu, wenn sie sich Ã¤ndert (siehe src/updater.ts).
const BUILD_ID = Date.now().toString(36)
const versionFile = (): Plugin => ({
  name: 'km-version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID, version: pkg.version }) })
    // Öffentliche Seite „Was ist neu“ (kolossmark.de/neu) aus dem Changelog
    this.emitFile({ type: 'asset', fileName: 'neu/index.html', source: newsPage() })
  },
})
export default defineConfig({
  plugins: [vue(), versionFile()],
  // Entwicklung und Tests: Die Spielteile werden seit v0.98 nachgeladen. Der Dev-Server übersetzt sie sonst erst beim ersten Abruf,
  // was im ausgelasteten Testlauf Sekunden kostet. Vorwärmen wie früher durch die festen Importe (wirkt nicht auf den Build).
  server: { warmup: { clientFiles: ['./src/components/*.vue', './src/*.ts', './src/shared/*.ts'] } },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Firebase, Vue und Icons ändern sich selten: eigene Dateien, die der Browser länger behält. three bleibt im nachgeladenen 3D-Paket.
        manualChunks(id) {
          // Eigene Daten, die sich selten aendern: Geschichten-Kapitel (stabil) und Changelog (aendert sich je Release, soll aber den Haupt-Chunk nicht mitaendern)
          if (id.includes('/src/shared/storyChapters')) return 'story'
          if (id.endsWith('/src/shared/community.ts')) return 'changelog'
          if (!id.includes('node_modules')) return
          if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'firebase'
          if (id.includes('/@vue/') || id.includes('/vue/')) return 'vue'
          if (id.includes('/lucide-vue-next/')) return 'icons'
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
})
