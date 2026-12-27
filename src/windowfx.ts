// Fenster-Feinschliff (v0.100): Scroll-Hinweis, Esc-Taste und leichte Neigung der geöffneten Fenster.
// Rein visuell: ein einziges Hinweis-Element und CSS-Variablen, keine Eingriffe in die Fenster selbst.
// (Selektoren ohne Leerzeichen, damit der i18n-Extraktor sie nicht für Texte hält.)
import { t } from './i18n'
const SCROLLERS = '.overlay>.modal,.acc-back>.acc,.legal-back>.legal>article'
const CLOSERS = '.overlay>.modal>:is(.x,.close):first-child,.acc-back>.acc>.x:first-child,.legal-back>.legal>header>.x'
let hint: HTMLButtonElement | null = null
let target: HTMLElement | null = null
let queued = false

const reduced = () => window.matchMedia('(prefers-reduced-motion:reduce)').matches
const touch = () => window.matchMedia('(pointer:coarse)').matches
/** Fenster, in denen schon gescrollt wurde: Der Hinweis hat seinen Zweck erfüllt. */
const scrolled = new WeakSet<Element>()

/** Das oberste Fenster, das wirklich scrollen kann (sonst die Basis-Leiste). */
function findScroller(): HTMLElement | null {
  const wins = [...document.querySelectorAll<HTMLElement>(SCROLLERS)]
  const open = wins.length > 0 || !!document.querySelector('.overlay,.acc-back,.legal-back')
  const list = open ? wins : [document.querySelector<HTMLElement>('aside.base')].filter(Boolean) as HTMLElement[]
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i]
    const oy = getComputedStyle(e).overflowY
    if ((oy === 'auto' || oy === 'scroll') && e.scrollHeight > e.clientHeight + 24) return e
  }
  return null
}

function ensureHint() {
  if (hint) return hint
  hint = document.createElement('button')
  hint.type = 'button'
  hint.className = 'km-scrollhint'
  hint.setAttribute('aria-label', t('Weiter nach unten'))
  hint.appendChild(document.createElement('i'))
  hint.addEventListener('click', () => { target?.scrollBy({ top: Math.max(120, target.clientHeight * 0.8), behavior: reduced() ? 'auto' : 'smooth' }) })
  document.body.appendChild(hint)
  return hint
}

function update() {
  queued = false
  const el = findScroller()
  target = el
  const h = ensureHint()
  const left = el ? el.scrollHeight - el.scrollTop - el.clientHeight : 0
  if (!el || left <= 24 || !touch() || scrolled.has(el)) { h.classList.remove('on'); return }
  const r = el.getBoundingClientRect()
  const bottom = Math.min(r.bottom, window.innerHeight)
  // Mitte unten im Fenster, innerhalb des sichtbaren Bereichs (Home-Balken des iPhones bleibt frei)
  h.style.left = `${Math.round(Math.min(Math.max(r.left, 0) + Math.min(r.width, window.innerWidth) / 2, window.innerWidth - 24))}px`
  h.style.top = `${Math.round(bottom - 52)}px`
  h.classList.add('on')
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update) } }

// Neigung (nur Maus): Fenster dreht sich höchstens ±1,2° zum Zeiger
let tiltEl: HTMLElement | null = null
function onMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || reduced()) return
  const m = (e.target as Element | null)?.closest?.('.overlay>.modal') as HTMLElement | null
  if (tiltEl && tiltEl !== m) { tiltEl.style.removeProperty('--kx'); tiltEl.style.removeProperty('--ky') }
  tiltEl = m
  if (!m || m.classList.contains('tower') || m.classList.contains('dive')) return
  const r = m.getBoundingClientRect()
  const nx = ((e.clientX - r.left) / r.width - 0.5) * 2
  const ny = ((e.clientY - r.top) / r.height - 0.5) * 2
  m.style.setProperty('--kx', `${(nx * 1.2).toFixed(2)}deg`)
  m.style.setProperty('--ky', `${(-ny * 1.0).toFixed(2)}deg`)
}

/** Esc schließt das oberste Fenster (Tastatur am PC). In Eingabefeldern nimmt Esc nur den Fokus weg. */
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const el = e.target as HTMLElement | null
  if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { el.blur(); return }
  const xs = document.querySelectorAll<HTMLButtonElement>(CLOSERS)
  const x = xs[xs.length - 1]
  if (x && !x.disabled) { e.preventDefault(); x.click() }
}

export function initWindowFx() {
  if (typeof document === 'undefined') return
  document.addEventListener('keydown', onKey)
  document.addEventListener('scroll', (e) => { const el = e.target as Element | null; if (el instanceof HTMLElement && el.scrollTop > 40) scrolled.add(el); queue() }, { capture: true, passive: true })
  window.addEventListener('resize', queue, { passive: true })
  window.addEventListener('orientationchange', queue, { passive: true })
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true })
  if (window.matchMedia('(hover:hover)').matches && window.matchMedia('(pointer:fine)').matches) document.addEventListener('pointermove', onMove, { passive: true })
  queue()
}
