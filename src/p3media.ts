// Erklärvideos aus public/vid/manifest.json (Paket blender). Fehlt die Datei oder der Schlüssel, passiert nichts.
let manifest: Promise<Record<string, string>> | null = null
function load(): Promise<Record<string, string>> {
  if (!manifest) manifest = fetch('/vid/manifest.json').then((r) => (r.ok ? r.json() : {})).then((j) => (j && typeof j === 'object' ? j as Record<string, string> : {})).catch(() => ({}))
  return manifest
}
export async function videoFor(key: string | undefined): Promise<string | null> {
  if (!key) return null
  const m = await load()
  const v = m[key]
  return typeof v === 'string' && v.startsWith('/') ? v : null
}
