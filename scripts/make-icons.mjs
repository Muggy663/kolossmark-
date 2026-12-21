// Rendert public/icon.svg in die PNG-Größen für Web-App, iPhone und Benachrichtigungen.
//  - icon-192/512: mit runden Ecken (Desktop-App, Browser)
//  - apple-touch-icon, icon-maskable: randlos (iPhone und Android runden selbst; maskable mit Sicherheitsrand)
//  - badge: weiße Silhouette aus public/badge.svg (Android zeigt in der Statusleiste nur die Form)
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const rounded = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8')
const bleed = rounded.replace(' clip-path="url(#r)"', '')
// Android-Maske schneidet bis zu 20 % weg: Hintergrund randlos, Wal und Ring auf 80 % in die Mitte
const safe = bleed.replace('  <!-- Halo', '  <g transform="translate(256 256) scale(0.8) translate(-256 -256)">\n  <!-- Halo').replace(/\n  <\/g>\n<\/svg>\s*$/, '\n  </g>\n  </g>\n</svg>\n')
if (safe === bleed) throw new Error('Maskable-Variante: Markierungen in icon.svg nicht gefunden')
const badge = readFileSync(new URL('../public/badge.svg', import.meta.url), 'utf8')
const out = (name) => new URL(`../public/${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1')
const browser = await chromium.launch()
// [Größe, Datei, SVG, Innenmaß-Anteil, Hintergrund]
const JOBS = [
  [512, 'icon-512.png', rounded, 1, 'transparent'],
  [192, 'icon-192.png', rounded, 1, 'transparent'],
  [180, 'apple-touch-icon.png', bleed, 1, '#04050c'],
  [512, 'icon-maskable.png', safe, 1, '#04050c'],
  [96, 'badge.png', badge, 0.84, 'transparent'],
]
for (const [size, name, svg, share, bg] of JOBS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const inner = Math.round(size * share)
  await page.setContent(`<html><body style="margin:0;background:${bg};display:grid;place-items:center;height:${size}px">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`)
  await page.screenshot({ path: out(name), omitBackground: bg === 'transparent' })
  await page.close()
  console.log('erstellt', name)
}
await browser.close()
