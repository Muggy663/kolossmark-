// v0.105 p1: Helfer fuer kleine Bilder. Liefert AVIF/WebP-Quellen neben dem Originalbild, wenn die Varianten existieren.
// Aktuell liegen in public/ nur kleine Bilder (WebP, Icons); die AVIF-Erzeugung braucht "sharp" (nicht installiert, siehe pkg105-p1.md).
export interface PictureSource { type: string; srcset: string }
/** "/shots/stadt.jpg" -> "/shots/stadt.avif" */
export function swapExt(src: string, ext: string): string {
  return src.replace(/\.(png|jpe?g|webp|avif)(\?.*)?$/i, '.' + ext + '$2')
}
/** Quellenliste fuer <picture>: AVIF zuerst, dann WebP; das Originalbild bleibt <img src>. */
export function pictureSources(src: string, formats: Array<'avif' | 'webp'> = ['avif', 'webp']): PictureSource[] {
  return formats.filter((f) => !src.toLowerCase().endsWith('.' + f)).map((f) => ({ type: 'image/' + f, srcset: swapExt(src, f) }))
}
/** srcset mit mehreren Breiten, z. B. srcsetFor('/a.webp', [400, 800]) -> "/a-400.webp 400w, /a-800.webp 800w". */
export function srcsetFor(src: string, widths: number[]): string {
  const m = /^(.*)\.([a-z0-9]+)(\?.*)?$/i.exec(src)
  if (!m) return src
  return widths.map((w) => `${m[1]}-${w}.${m[2]}${m[3] ?? ''} ${w}w`).join(', ')
}