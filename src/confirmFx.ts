// Bestätigungseffekt wie beim Bauen: Die Karte leuchtet kurz auf und die Kosten steigen als Text daran hoch.
// Benutzung: const { fx, fire, on } = useConfirmFx(); nach einer erfolgreichen Aktion fire('schluessel', kosten).
// Im Template: <li :class="{ 'fx-on': on('schluessel') }"><span v-if="on('schluessel')" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
// Die Klassen fx-on und fx-float liegen global in style.css.
import { ref } from 'vue'
import { fmt, RES_LABEL } from './format'
import { sfx } from './sound'

type Cost = Partial<Record<'erz' | 'kristall' | 'plasma', number>>

export function useConfirmFx() {
  const fx = ref<{ key: string; text: string; id: number } | null>(null)
  /** Effekt auslösen. `extra` ergänzt Text hinter den Kosten (z. B. „+2 Splitter“ oder „✓ erforscht“). */
  function fire(key: string, cost?: Cost | null, extra = '', sound: 'build' | 'reward' = 'build') {
    const parts = (['erz', 'kristall', 'plasma'] as const).filter((k) => (cost?.[k] ?? 0) > 0).map((k) => `−${fmt(cost![k]!)} ${RES_LABEL[k]}`)
    if (extra) parts.push(extra)
    fx.value = { key, text: parts.join('  '), id: Date.now() }
    sfx(sound)
    setTimeout(() => { if (fx.value?.key === key) fx.value = null }, 1600)
  }
  const on = (key: string) => fx.value?.key === key
  return { fx, fire, on }
}
