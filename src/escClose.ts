// Escape schließt ein Fenster (wichtig für Tastatur und Hardware-Tastatur am Tablet).
// Liegen mehrere Fenster übereinander, schließt Escape nur das oberste (zuletzt geöffnete).
import { onBeforeUnmount, onMounted } from 'vue'
const stack: symbol[] = []
export function useEscClose(close: () => void) {
  const id = Symbol('esc')
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
    if (stack[stack.length - 1] !== id) return
    close()
  }
  onMounted(() => { stack.push(id); window.addEventListener('keydown', onKey) })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKey)
    const i = stack.indexOf(id)
    if (i >= 0) stack.splice(i, 1)
  })
}
