import { reactive } from 'vue'

// Neuer Schlüssel seit der kürzeren Einweisung (v0.87): alte Schrittnummern passen nicht mehr
const KEY = 'km-tutorial-2'

export const tutorial = reactive({
  active: false,
  step: 0,
  mandatory: false,   // Pflicht-Einführung für neue Spieler (ohne Beenden)
})

try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { active: boolean; step: number; mandatory?: boolean } | null
  if (saved) Object.assign(tutorial, saved)
} catch { /* ignorieren */ }

function save() { localStorage.setItem(KEY, JSON.stringify({ active: tutorial.active, step: tutorial.step, mandatory: tutorial.mandatory })) }

export function startTutorial(mandatory = false) { tutorial.active = true; tutorial.step = 0; tutorial.mandatory = mandatory; save() }
export function stopTutorial() { tutorial.active = false; save() }
export function nextStep(total: number) {
  tutorial.step++
  if (tutorial.step >= total) { tutorial.active = false; tutorial.mandatory = false }
  save()
}
export function prevStep() { tutorial.step = Math.max(0, tutorial.step - 1); save() }
