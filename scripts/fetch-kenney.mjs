import { chromium } from 'playwright'
import fs from 'fs'
const dir = process.env.USERPROFILE + '/.kolossmark-tools/assets'
fs.mkdirSync(dir, { recursive: true })
const b = await chromium.launch()
const ctx = await b.newContext({ acceptDownloads: true })
const p = await ctx.newPage()
for (const kit of process.argv.slice(2)) {
  await p.goto('https://kenney.nl/assets/' + kit, { waitUntil: 'domcontentloaded' })
  const dl = p.waitForEvent('download', { timeout: 60000 })
  await p.$eval('#donate-text', (el) => el.click())
  const d = await dl
  await d.saveAs(`${dir}/${kit}.zip`)
  console.log(kit, fs.statSync(`${dir}/${kit}.zip`).size)
}
await b.close()
