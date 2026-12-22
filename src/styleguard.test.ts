import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Vue kürzt in scoped CSS `:global(a) .b` auf `a` – die Regel träfe dann das ganze Element a (z. B. html).
describe('Scoped CSS', () => {
  it('nutzt :global(...) nie mit nachfolgendem Selektor', () => {
    const bad: string[] = []
    for (const dir of ['src', 'src/components']) {
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.vue'))) {
        const css = readFileSync(join(dir, f), 'utf8').split('<style').slice(1).join('')
        for (const m of css.match(/:global\([^)]*\)\s*[.#\w[]/g) ?? []) bad.push(`${f}: ${m}`)
      }
    }
    expect(bad).toEqual([])
  })
})
