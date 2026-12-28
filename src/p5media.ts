// v0.105 p5: Medien-Manifeste (Kapitelbilder, Comic, Gegnerbilder) laden. Fehlt eine Datei, bleibt der Wert null.
import { ref } from 'vue'

const cache = new Map<string, Promise<unknown>>()
async function load<T>(url: string): Promise<T | null> {
  if (!cache.has(url)) {
    cache.set(url, fetch(url, { cache: 'force-cache' }).then(async (r) => {
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null
      const j = await r.json()
      return j && typeof j === 'object' ? j : null
    }).catch(() => null))
  }
  return (await cache.get(url)) as T | null
}
export const loadChapterImages = () => load<Record<string, string>>('/img/chapters/manifest.json')
export const loadComic = () => load<Record<string, string[]>>('/img/comic/manifest.json')
export const loadEnemyImages = () => load<Record<string, string>>('/img/enemies/manifest.json')

/** Reaktive Kapitelbilder (leer, bis das Manifest da ist). Für StoryCard: `const { chapters } = useChapterImages()` und `chapterImage(no, chapters.value)`. */
export function useChapterImages() {
  const chapters = ref<Record<string, string> | null>(null)
  void loadChapterImages().then((m) => { chapters.value = m })
  return { chapters }
}
