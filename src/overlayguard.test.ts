// Jedes Fenster mit class="overlay" muss seine Ebene selbst festlegen (fixed, z-index, Hintergrund).
// Sonst liegt es unsichtbar im Seitenfluss unter Karte und Stadt (Fehler im Kolonie-Fenster v0.106).
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

describe('Fenster-Ebenen', () => {
  it('jede Komponente mit .overlay definiert .overlay mit position: fixed', () => {
    const dir = path.join(__dirname, 'components')
    const missing: string[] = []
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.vue'))) {
      const s = fs.readFileSync(path.join(dir, f), 'utf8')
      if (!/class="overlay[\s"]/.test(s)) continue
      const rule = s.match(/\.overlay\s*[{,][^}]*\}/)
      if (!rule || !/position:\s*fixed/.test(rule[0])) missing.push(f)
    }
    expect(missing).toEqual([])
  })
})
