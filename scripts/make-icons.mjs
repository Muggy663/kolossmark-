// Rendert public/icon.svg in die PNG-Größen für Web-App, iPhone und Benachrichtigungen.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8')
const browser = await chromium.launch()
for (const [size, name, pad] of [[512, 'icon-512.png', 0], [192, 'icon-192.png', 0], [180, 'apple-touch-icon.png', 0], [512, 'icon-maskable.png', 0.1], [96, 'badge.png', 0]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const inner = Math.round(size * (1 - pad * 2))
  await page.setContent(`<html><body style="margin:0;background:#03040c;display:grid;place-items:center;height:${size}px">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`)
  await page.screenshot({ path: new URL(`../public/${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), omitBackground: false })
  await page.close()
  console.log('erstellt', name)
}
await browser.close()
