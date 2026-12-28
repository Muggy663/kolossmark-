// Eine-Hand-Modus (v0.105, Paket p2): Das Hauptmenü öffnet sich unten im Daumenbereich.
// Fenster docken per CSS unten an (Block „v0.105 p2“ am Ende von style.css); hier nur das Menü,
// weil es in der Werkzeugleiste oben hängt und sein Abstand zum unteren Rand gemessen werden muss.
import { watch } from 'vue'
import { oneHand } from './prefs'

/** Oberkante des Menüs relativ zu seinem Elternelement, damit es unten am Bildschirm endet (nie über den oberen Rand). */
export function menuTopFor(viewH: number, parentTop: number, menuH: number, bottomGap = 76): number {
  const top = viewH - bottomGap - menuH - parentTop
  return Math.max(8 - parentTop, Math.round(top))
}

const small = () => window.innerWidth <= 760 || window.innerHeight <= 520

let installed = false
export function initOneHand() {
  if (installed || typeof document === 'undefined') return
  installed = true
  const place = () => {
    const m = document.querySelector('.tbmore.open') as HTMLElement | null
    if (!m) return
    if (!oneHand.value || !small()) { m.style.removeProperty('--p2-menu-top'); return }
    const p = m.offsetParent as HTMLElement | null
    if (!p) return
    m.style.setProperty('--p2-menu-top', `${menuTopFor(window.innerHeight, p.getBoundingClientRect().top, m.offsetHeight)}px`)
  }
  // App.vue setzt beim offenen Menü die Klasse km-menu auf <body>
  new MutationObserver(() => { if (document.body.classList.contains('km-menu')) requestAnimationFrame(place) })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] })
  window.addEventListener('resize', place)
  watch(oneHand, place)
}
