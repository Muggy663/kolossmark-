// Escape schließt ein Fenster (wichtig für Tastatur und Hardware-Tastatur am Tablet).
import { onBeforeUnmount, onMounted } from 'vue'

export function useEscClose(close: () => void) {
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) close() }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}
