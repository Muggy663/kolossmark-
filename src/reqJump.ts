// Sprung zu einer fehlenden Voraussetzung: Wer „Lager 3 ✗“ antippt, landet direkt auf der Karte des Lagers
// (richtiger Tab, richtiger Bereich, Filter aus, Karte unter der Tableiste sichtbar und kurz hervorgehoben).
// ReqList und die Stadtkarte rufen nur `requestJump`; das Basisfenster (BasePanel) führt den Sprung aus.
import { ref } from 'vue'
import type { ReqKey } from './shared/requirements'

export interface JumpTarget { kind: 'building' | 'gene'; key: ReqKey; level?: number }
export interface JumpFocus extends JumpTarget { id: number; at: number }

let seq = 0
/** Offener, noch nicht ausgeführter Sprung (das Basisfenster holt ihn ab). */
export const jumpPending = ref<JumpFocus | null>(null)
/** Karte, die gerade hervorgehoben wird (einige Sekunden). */
export const jumpFocus = ref<JumpFocus | null>(null)
const HIGHLIGHT_MS = 4500
let clearTimer: ReturnType<typeof setTimeout> | undefined

export function requestJump(t: JumpTarget) {
  const f: JumpFocus = { kind: t.kind, key: t.key, level: t.level, id: ++seq, at: Date.now() }
  jumpPending.value = f
  jumpFocus.value = f
  if (clearTimer) clearTimeout(clearTimer)
  clearTimer = setTimeout(() => { if (jumpFocus.value?.id === f.id) jumpFocus.value = null }, HIGHLIGHT_MS)
}
/** Gerade (innerhalb der letzten 1,5 s) ein Sprung angefordert? Dann dürfen andere Öffnen-Wege nicht dazwischenfunken. */
export const jumpRecent = () => !!jumpFocus.value && Date.now() - jumpFocus.value.at < 1500
export const isJumpHl = (kind: 'building' | 'gene', key: string) => jumpFocus.value?.kind === kind && jumpFocus.value.key === key

/** Karte so scrollen, dass sie unter der klebenden Tableiste des Basisfensters sichtbar ist. */
export function scrollCardIntoView(el: HTMLElement, minDelta = 0) {
  const root = el.closest('aside.base') as HTMLElement | null
  if (!root) { el.scrollIntoView({ block: 'center' }); return }
  const tabs = root.querySelector('.tabs') as HTMLElement | null
  const rr = root.getBoundingClientRect()
  // Unterkante der Tableiste, so wie sie nach dem Scrollen klebt (oberer Rand des Fensters plus Höhe der Leiste)
  const stick = tabs ? tabs.getBoundingClientRect().height : 0
  const er = el.getBoundingClientRect()
  const gap = 8
  const avail = root.clientHeight - stick
  let delta = er.top - rr.top - stick - gap
  // Kleine Karten ein Stück tiefer setzen, damit man die Umgebung sieht
  if (er.height < avail * 0.6) delta -= Math.min(40, (avail - er.height) / 6)
  // Korrekturen nach dem ersten Scrollen nur bei echter Abweichung (sonst kämpft man gegen den Finger des Spielers)
  if (Math.abs(delta) < minDelta) return
  root.scrollTop += delta
}

/** Wartet, bis die Karte im DOM ist (Tab und Bereich werden gerade erst umgeschaltet), scrollt hin und korrigiert nach dem Layout noch einmal. */
export function focusCard(selector: string, maxWaitMs = 2000): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const t0 = Date.now()
    const tick = () => {
      const el = document.querySelector(selector) as HTMLElement | null
      if (el && el.getClientRects().length) {
        scrollCardIntoView(el)
        // Bilder, Größenwechsel des Fensters und Einblend-Animationen verschieben die Karte noch einmal
        setTimeout(() => scrollCardIntoView(el, 12), 120)
        setTimeout(() => scrollCardIntoView(el, 12), 450)
        resolve(el)
      } else if (Date.now() - t0 > maxWaitMs) resolve(null)
      else setTimeout(tick, 40)
    }
    tick()
  })
}
