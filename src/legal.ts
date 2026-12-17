// Rechtstexte (Impressum, Datenschutz, Nutzungsbedingungen) und ihr Zustand. Direkt aufrufbar über #impressum, #datenschutz, #nutzung.
import { ref } from 'vue'

export type LegalPage = 'impressum' | 'datenschutz' | 'nutzung'
export const LEGAL_PAGES: { key: LegalPage; title: string }[] = [
  { key: 'impressum', title: 'Impressum' },
  { key: 'datenschutz', title: 'Datenschutz' },
  { key: 'nutzung', title: 'Nutzungsbedingungen' },
]
export const legalOpen = ref<LegalPage | null>(null)
const fromHash = (): LegalPage | null => {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace('#', '')
  return LEGAL_PAGES.some((p) => p.key === h) ? (h as LegalPage) : null
}
export function openLegal(p: LegalPage) {
  legalOpen.value = p
  if (typeof history !== 'undefined') history.replaceState(null, '', '#' + p)
}
export function closeLegal() {
  legalOpen.value = null
  if (typeof history !== 'undefined' && fromHash()) history.replaceState(null, '', location.pathname + location.search)
}
export function initLegalHash() {
  legalOpen.value = fromHash()
  if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { legalOpen.value = fromHash() })
}

export const OPERATOR = { name: 'Marcel Bünger', street: 'Luisenstr. 10', city: '37574 Einbeck', mail: 'muggy89@gmx.de' }
export const LEGAL_STAND = 'Stand: Dezember 2026'
