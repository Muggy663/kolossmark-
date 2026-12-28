// Fenster schließen in 3D (v0.106 k4): Gegenstück zur Öffnungsanimation aus v0.105 p13.
//
// Ansatz „Geist“: Die Fenster verschwinden per v-if. Ein MutationObserver bemerkt das Entfernen eines Fenster-Hintergrunds
// (.overlay, .acc-back, .legal-back, .mg-back, .sc-back) oder der Basis-Leiste (aside.base) und hängt den entfernten Knoten
// kurz wieder an die alte Stelle. Er ist dann inert, nicht klickbar (pointer-events: none) und blendet in 240 ms aus.
// Warum nicht <Transition>? Dafür müsste jede der rund 100 Einbindungen in App.vue und in Unterkomponenten umschlossen
// werden (viele Konflikte bei paralleler Arbeit, Fenster mit eigenem v-if im Inneren blieben ohne Effekt).
// Der Geist ist der Originalknoten, Vue hat ihn schon ausgehängt und fasst ihn nicht mehr an. Er bleibt höchstens 300 ms im DOM,
// ohne bleibende Transform (die Animation läuft nur am Geist, danach wird er entfernt).

export const LEAVE_MS = 240
/** Sicherheits-Timer: Spätestens dann ist der Geist weg, auch wenn animationend ausbleibt. */
export const LEAVE_FALLBACK_MS = 300
export const MAX_GHOSTS = 3
export const BACK_SELECTOR = '.overlay,.acc-back,.legal-back,.mg-back,.sc-back'
export const GHOST_CLASS = 'km-k4-ghost'

export interface LeaveContext {
  /** navigator.webdriver (Playwright, E2E, Design-Check) */
  webdriver: boolean
  /** prefers-reduced-motion: reduce */
  reduced: boolean
  /** html.km-lessmotion */
  lessMotion: boolean
  /** Leistungsstufe: 'sparsam' schaltet ab */
  perf: string
  /** html.akku-lite: jedes Touch-Gerät (Handy, Tablet), nur die einfache Variante */
  akkuLite: boolean
  /** html.akku-spar: Sparmodus aktiv */
  akkuSpar: boolean
  /** Dokument im Hintergrund (Tab nicht sichtbar) */
  hidden: boolean
}

export type LeaveStyle = 'full' | 'simple' | null

/**
 * Welche Schließ-Animation? null: sofort weg (Testumgebung, weniger Bewegung, Sparstufe, Sparmodus, Tab im Hintergrund).
 * 'simple': nur Ausblenden und leichtes Absinken (Touch-Geräte, wie das einfache Einblenden aus p13).
 * 'full': 3D-Kippung (Maus-Geräte).
 */
export function leaveStyle(c: LeaveContext): LeaveStyle {
  if (c.webdriver || c.reduced || c.lessMotion || c.akkuSpar || c.hidden || c.perf === 'sparsam') return null
  // v0.106.1: Auf Touch-Geräten kein Geist mehr (das Wiedereinhängen entfernter Knoten flackerte auf Handys)
  return c.akkuLite ? null : 'full'
}
export const leaveAnimates = (c: LeaveContext): boolean => leaveStyle(c) !== null

export type LeaveKind = 'modal' | 'sheet'

/** Fenster (Hintergrund + Karte) oder die Basis-Leiste (kippt nach unten weg). Alles andere: kein Geist. */
export function leaveKind(tag: string, classes: readonly string[]): LeaveKind | null {
  const has = (c: string) => classes.includes(c)
  if (classes.includes(GHOST_CLASS)) return null
  // Vue-<Transition> animiert dieses Element schon selbst: nicht doppelt
  if (classes.some((c) => /-leave(-active|-to|-from)?$/.test(c))) return null
  if (tag === 'ASIDE' && has('base')) return 'sheet'
  if (['overlay', 'acc-back', 'legal-back', 'mg-back', 'sc-back'].some(has)) return 'modal'
  return null
}

/** Ein im selben Stapel neu eingefügtes Element gleicher Art (Fenster wird ersetzt, nicht geschlossen): kein Geist. */
export function isReplacement(removed: readonly string[], added: ReadonlyArray<readonly string[]>): boolean {
  const key = (cl: readonly string[]) => cl.filter((c) => c !== 'on').sort().join('.')
  const k = key(removed)
  return added.some((a) => key(a) === k)
}

function currentContext(): LeaveContext {
  const root = document.documentElement
  return {
    webdriver: !!navigator.webdriver,
    reduced: window.matchMedia('(prefers-reduced-motion:reduce)').matches,
    lessMotion: root.classList.contains('km-lessmotion'),
    perf: root.classList.contains('km-perf-sparsam') ? 'sparsam' : 'x',
    akkuLite: root.classList.contains('akku-lite'),
    akkuSpar: root.classList.contains('akku-spar'),
    hidden: document.visibilityState === 'hidden',
  }
}

let live = 0
function ghostify(node: Element, parent: Node, next: Node | null, kind: LeaveKind, style: 'full' | 'simple') {
  if (live >= MAX_GHOSTS) return
  const el = node as HTMLElement
  el.classList.add(GHOST_CLASS, kind === 'sheet' ? 'km-k4-sheet' : 'km-k4-modal', style === 'simple' ? 'km-k4-simple' : 'km-k4-full')
  el.setAttribute('inert', '')
  el.setAttribute('aria-hidden', 'true')
  el.removeAttribute('id')
  try { parent.insertBefore(el, next && next.parentNode === parent ? next : null) } catch { return }
  live++
  let done = false
  const finish = () => { if (done) return; done = true; live--; el.remove() }
  el.addEventListener('animationend', (e) => { if (e.target === el || (e.target as Element).parentElement === el) finish() })
  setTimeout(finish, LEAVE_FALLBACK_MS)
}

export function initLeaveFx() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
  new MutationObserver((records) => {
    let ctx: LeaveContext | null = null
    for (const r of records) {
      if (!r.removedNodes.length || !r.target.isConnected) continue
      for (const n of Array.from(r.removedNodes)) {
        if (n.nodeType !== 1) continue
        const el = n as Element
        if (el.isConnected) continue // nur verschoben, nicht entfernt
        if (!el.matches(BACK_SELECTOR) && !el.matches('aside.base')) continue
        const classes = Array.from(el.classList)
        const kind = leaveKind(el.tagName, classes)
        if (!kind) continue
        ctx = ctx || currentContext()
        const style = leaveStyle(ctx)
        if (!style) return
        // Am Desktop ersetzt die Basis-Leiste nicht mit Animation: nur Handy-Bottom-Sheet und Fenster
        if (kind === 'sheet' && !window.matchMedia('(max-width:760px)').matches) continue
        const added = records.filter((q) => q.target === r.target).flatMap((q) => Array.from(q.addedNodes)).filter((x): x is Element => x.nodeType === 1).map((x) => Array.from(x.classList))
        if (isReplacement(classes, added)) continue
        ghostify(el, r.target, r.nextSibling, kind, style)
      }
    }
  }).observe(document.body, { childList: true, subtree: true })
}
