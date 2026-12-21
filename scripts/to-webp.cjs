// Wandelt PNG-Renderbilder in kleine WebP-Bilder um (Browser-Canvas über Playwright, keine Zusatzpakete).
// Aufruf: node scripts/to-webp.cjs <eingang> <ausgang> [größe=256] [qualität=0.84]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const [inDir, outDir, size = '256', q = '0.84'] = process.argv.slice(2)
;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const b = await chromium.launch(); const p = await b.newPage()
  let total = 0, n = 0
  for (const f of fs.readdirSync(inDir).filter((x) => x.endsWith('.png'))) {
    const src = 'data:image/png;base64,' + fs.readFileSync(path.join(inDir, f)).toString('base64')
    const data = await p.evaluate(async ({ src, size, q }) => {
      const img = new Image(); img.src = src; await img.decode()
      const c = document.createElement('canvas'); c.width = c.height = size
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, size, size)
      return c.toDataURL('image/webp', q)
    }, { src, size: +size, q: +q })
    const buf = Buffer.from(data.split(',')[1], 'base64')
    fs.writeFileSync(path.join(outDir, f.replace(/\.png$/, '.webp')), buf); total += buf.length; n++
  }
  await b.close()
  console.log(`${n} Bilder, zusammen ${Math.round(total / 1024)} KB, im Schnitt ${Math.round(total / n / 1024)} KB`)
})()
