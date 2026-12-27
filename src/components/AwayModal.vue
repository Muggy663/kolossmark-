<script setup lang="ts">
// Rückkehr-Bericht nach mindestens sechs Stunden Pause: Kämpfe, Ernten, Spionage, Expeditionen und ein Hinweis auf volle Lager.
import { computed, onMounted, ref } from 'vue'
import { useEscClose } from '../escClose'
import { X, Swords, Shield, Wheat, Eye, Compass, Moon, Warehouse } from 'lucide-vue-next'
import { awayEventful, type AwaySummary } from '../shared/away'
import { isOverloaded, type PlayerState } from '../shared/economy'
import { fmt, fmtDur } from '../format'
import { t } from '../i18n'
const props = defineProps<{ summary: AwaySummary; live: PlayerState }>()
const emit = defineEmits<{ close: []; reports: [] }>()
useEscClose(() => emit('close'))
const okBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => okBtn.value?.focus({ preventScroll: true }))

const resLine = (r: { erz: number; kristall: number; plasma: number }, sign: string) =>
  ([['erz', 'Erz'], ['kristall', 'Kristall'], ['plasma', 'Plasma']] as const).filter(([k]) => r[k] > 0).map(([k, n]) => `${sign}${fmt(r[k])} ${t(n)}`).join(' · ')
const s = computed(() => props.summary)
const rows = computed(() => {
  const x = s.value, out: { icon: typeof Swords; cls: string; text: string; sub?: string }[] = []
  if (x.raidsWon || x.raidsLost) out.push({ icon: Swords, cls: x.raidsWon ? 'good' : 'bad', text: t(`Raubzüge: ${x.raidsWon} gewonnen, ${x.raidsLost} verloren`), sub: resLine(x.loot, '+') })
  if (x.defWon || x.defLost) out.push({ icon: Shield, cls: x.defLost ? 'bad' : 'good', text: t(`Angriffe auf dich: ${x.defWon} abgewehrt, ${x.defLost} verloren`), sub: resLine(x.lost, '−') })
  if (x.harvests) out.push({ icon: Wheat, cls: 'good', text: x.harvests === 1 ? t('1 Ernte eingebracht') : t(`${x.harvests} Ernten eingebracht`), sub: resLine(x.harvested, '+') })
  if (x.expeditions) out.push({ icon: Compass, cls: 'info', text: x.expeditions === 1 ? t('1 Expedition zurück') : t(`${x.expeditions} Expeditionen zurück`) })
  if (x.scoutedBy) out.push({ icon: Eye, cls: 'warn', text: x.scoutedBy === 1 ? t('1-mal ausspioniert') : t(`${x.scoutedBy}-mal ausspioniert`) })
  return out
})
const quiet = computed(() => !awayEventful(s.value))
const full = computed(() => isOverloaded(props.live))
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal away" role="dialog" aria-modal="true" aria-labelledby="away-h">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2 id="away-h">{{ $t('Während du weg warst') }} <small>{{ $t(`seit ${fmtDur(s.ms)}`) }}</small></h2>
      <ul v-if="!quiet" class="rows">
        <li v-for="(r, i) in rows" :key="i" :class="r.cls"><component :is="r.icon" :size="17" /><div><b>{{ r.text }}</b><span v-if="r.sub">{{ r.sub }}</span></div></li>
      </ul>
      <p v-else class="quiet"><Moon :size="17" /> {{ $t('Alles ruhig. Dein Koloss hat in Ruhe weiter produziert.') }}</p>
      <p v-if="full" class="full"><Warehouse :size="16" /> {{ $t('Dein Lager ist voll. Der Überschuss verdunstet: ausgeben, handeln oder Frachtgewölbe ausbauen.') }}</p>
      <div class="acts">
        <button v-if="!quiet" @click="emit('reports')">{{ $t('Berichte ansehen') }}</button>
        <button ref="okBtn" class="primary" @click="emit('close')">{{ $t('Weiter') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,4,14,0.7); backdrop-filter: blur(6px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(440px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 20px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,28,64,0.92), rgba(8,10,26,0.95)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6); }
.x { position: absolute; top: 12px; right: 12px; background: none !important; border: none !important; box-shadow: none !important; color: #dfe7ff !important; }
h2 { margin: 0 28px 14px 0; font-size: 18px; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
h2 small { font-family: var(--font); font-size: 12px; font-weight: 600; color: var(--muted); }
.rows { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 8px; }
.rows li { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--line); background: rgba(255,255,255,0.03); }
.rows li > svg { flex: none; margin-top: 1px; }
.rows li div { display: grid; gap: 2px; }
.rows li b { font-size: 13px; font-weight: 600; color: var(--text); }
.rows li span { font-size: 12px; color: var(--muted); }
.rows .good > svg { color: var(--mint); } .rows .bad > svg { color: var(--red); } .rows .info > svg { color: var(--cyan); } .rows .warn > svg { color: var(--gold); }
.quiet, .full { display: flex; gap: 8px; align-items: center; margin: 0 0 12px; font-size: 13px; line-height: 1.45; }
.quiet { color: var(--muted); }
.full { color: #ffb38a; }
.full svg, .quiet svg { flex: none; }
.acts { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.acts button { padding: 8px 16px; }
/* Handy quer: zwei Spalten, damit die Knöpfe ohne Scrollen sichtbar bleiben */
@media (max-height: 520px) {
  .modal { width: min(680px, 100%); padding: 14px 16px; }
  h2 { margin-bottom: 10px; font-size: 16px; }
  .rows { grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px; }
  .rows li { padding: 7px 10px; }
}
</style>
