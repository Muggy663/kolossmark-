<script setup lang="ts">
// v0.105 p3: Karte für den „Tag 2“-Brief (Kira Vell) und „Das hast du verpasst“ nach 7 Tagen Pause (Maren Tauk),
// dazu das stille Austragen aus der Neulingsbucht beim Login. Alles ohne Zeitplan und ohne neue Listener.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import PortraitImg from './PortraitImg.vue'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { t } from '../i18n'
import { fmtDur } from '../format'
import { useEscClose } from '../escClose'
import { speakLine, stopVoice } from '../voice'
import { awaySummary, awayEventful } from '../shared/away'
import { CHANGELOG } from '../shared/community'
import type { PlayerState } from '../shared/economy'
import type { Herd } from '../shared/herds'
import { RETURN_CHRONIT, changelogSince, dayTwoDue, dayTwoParagraphs, dayTwoSpeech, herdLogSince, isBayId, bayExpired, levelDiff, overnightProduction, returnPackFor } from '../shared/p3onboard'
import { p3Away } from '../p3state'

interface P3Player { name: string; joinedAt?: number; herdId?: string | null; returnPack?: { since: number; claimed: boolean }; newbieBay?: { until: number } }
const props = defineProps<{ uid: string; player: P3Player | null; live: PlayerState | null; reports: Parameters<typeof awaySummary>[0]; herd: Herd | null; busy: boolean }>()

const de = (x: number) => Math.round(x).toLocaleString('de-DE')
const SNAP = `km-p3-snap-${props.uid}`
const SEEN2 = `km-p3-day2-${props.uid}`
interface Snap { at: number; b: Record<string, number> }
let prevSnap: Snap | null = null
try { prevSnap = JSON.parse(localStorage.getItem(SNAP) ?? 'null') } catch { /* ignorieren */ }
function saveSnap() {
  if (!props.live) return
  try { localStorage.setItem(SNAP, JSON.stringify({ at: Date.now(), b: { ...props.live.buildings } })) } catch { /* privater Modus */ }
}
const onHide = () => { if (document.visibilityState === 'hidden') saveSnap() }
onMounted(() => { document.addEventListener('visibilitychange', onHide); window.addEventListener('pagehide', saveSnap) })
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', saveSnap); clearTimeout(timer); stopVoice() })

interface Brief {
  kind: 'day2' | 'return'
  who: string; castId: string; title: string
  paras: string[]
  list: string[]
  speech: string
}
const brief = ref<Brief | null>(null)
const shown = ref(false)
const decided = ref(false)
const busyClaim = ref(false)
const error = ref('')
let timer = 0

function build(): Brief | null {
  const p = props.player, live = props.live, since = p3Away.value
  if (!p || !live || !since) return null
  const now = Date.now()
  const aw = awaySummary(props.reports, p.name, since, now)
  if (p.returnPack && !p.returnPack.claimed) {
    const days = Math.max(7, Math.round((now - p.returnPack.since) / 86_400_000))
    const news = changelogSince(CHANGELOG, p.returnPack.since)
    const hl = herdLogSince(props.herd?.log, p.returnPack.since)
    const paras = [`Du warst ${days} Tage fort. Das ist passiert.`]
    const list: string[] = []
    for (const n of news) list.push(`Neu in ${n.version}: ${n.text}`)
    for (const l of hl) list.push(`Herde: ${l.text}`)
    if (aw && awayEventful(aw)) {
      if (aw.defWon + aw.defLost) list.push(`Angriffe auf dich: ${aw.defWon} abgewehrt, ${aw.defLost} verloren`)
      if (aw.raidsWon + aw.raidsLost) list.push(`Raubzüge: ${aw.raidsWon} gewonnen, ${aw.raidsLost} verloren`)
      if (aw.harvests) list.push(`${aw.harvests} Ernten eingebracht`)
    }
    if (!list.length) list.push('Es war ruhig. Dein Koloss hat in Ruhe weiter produziert.')
    const pack = returnPackFor(live.buildings as never)
    return {
      kind: 'return', who: 'Maren Tauk', castId: 'maren', title: 'Das hast du verpasst', paras, list,
      speech: `Willkommen zurück, Kommandant. ${paras[0]} ${list.slice(0, 3).join('. ')}. Für dich liegt ein kleines Rückkehr-Paket bereit: ${pack.chronit} Chronit und ein paar Rohstoffe.`,
    }
  }
  if (dayTwoDue(p.joinedAt, now, localStorage.getItem(SEEN2) === '1')) {
    const hours = (now - since) / 3_600_000
    const diff = prevSnap && prevSnap.at <= now ? levelDiff(prevSnap.b, live.buildings as Record<string, number>) : null
    const paras = dayTwoParagraphs({
      hours, produced: overnightProduction(live.buildings as never, now - since), levels: diff ? diff.levels : null,
      raidsWon: aw?.raidsWon ?? 0, raidsLost: aw?.raidsLost ?? 0, defWon: aw?.defWon ?? 0, defLost: aw?.defLost ?? 0, scoutedBy: aw?.scoutedBy ?? 0,
    }, de)
    return { kind: 'day2', who: 'Kira Vell', castId: 'kira', title: 'Was über Nacht geschah', paras, list: [], speech: dayTwoSpeech(paras) }
  }
  return null
}

function maybeShow() {
  if (decided.value || props.busy || !props.player || !props.live || p3Away.value === undefined) return
  decided.value = true
  clearTimeout(timer)
  // Nach dem Rückkehr-Bericht (AwayModal, 2,5 s) und dem Toast-Schwall kurz warten
  timer = window.setTimeout(() => {
    if (props.busy) { decided.value = false; return }   // ein anderes Fenster ist offen: später noch einmal versuchen
    const b = build()
    if (!b) return
    brief.value = b
    shown.value = true
    if (b.kind === 'day2') { try { localStorage.setItem(SEEN2, '1') } catch { /* ignorieren */ } }
    speakLine(b.who, b.speech.replace(/\s+/g, ' '), { portrait: `/img/cast/${b.castId}.webp`, silentStage: true })
  }, 3600)
}
watch(() => [props.player, props.live, props.busy, p3Away.value] as const, maybeShow, { immediate: true })

function close() { shown.value = false; stopVoice() }
useEscClose(() => { if (shown.value) close() })
const pack = computed(() => props.live ? returnPackFor(props.live.buildings as never) : null)
async function claim() {
  busyClaim.value = true; error.value = ''
  try {
    const r = await api.claimReturnPack()
    toast('🎁 Rückkehr-Paket', `+${r.data.chronit} Chronit · +${de(r.data.res)} Rohstoffe`, 'epic', 5000)
    close()
  } catch (e) { error.value = failMsg(e) } finally { busyClaim.value = false }
}

// Neulingsbucht: nach 3 Tagen beim nächsten Login still austragen (ein Aufruf, nur wenn nötig)
let bayChecked = false
watch(() => props.player, (p) => {
  if (bayChecked || !p || !isBayId(p.herdId) || !bayExpired(p.newbieBay?.until, Date.now())) return
  bayChecked = true
  api.p3NewbieBay({ action: 'check' }).then((r) => {
    if (r.data.left) toast('🐋 Die Neulingsbucht liegt hinter dir', 'Drei Tage sind um. Such dir jetzt eine echte Herde. Dort warten Wochenziele, Projekte und Verbündete.', 'epic', 10000)
  }).catch(() => { bayChecked = false })
}, { immediate: true })
</script>

<template>
  <div v-if="shown && brief" class="overlay" @click.self="close">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="$t(brief.title)">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="close"><X :size="18" /></button>
      <header>
        <PortraitImg :src="`/img/cast/${brief.castId}.webp`" :name="brief.who" :size="54" round />
        <div><h2>{{ $t(brief.title) }}</h2><small>{{ brief.who }}</small></div>
      </header>
      <p v-for="(p, i) in brief.paras" :key="i" class="para">{{ $t(p) }}</p>
      <ul v-if="brief.list.length" class="list"><li v-for="(l, i) in brief.list" :key="i">{{ $t(l) }}</li></ul>
      <p v-if="brief.kind === 'return' && pack" class="gift">{{ $t(`🎁 Rückkehr-Paket: +${RETURN_CHRONIT} Chronit und Rohstoffe für ungefähr 6 Stunden Förderung, fair gedeckelt.`) }}</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <div class="acts">
        <button v-if="brief.kind === 'return'" class="primary" :disabled="busyClaim" @click="claim">{{ $t('Paket abholen') }}</button>
        <button :class="brief.kind === 'return' ? '' : 'primary'" @click="close">{{ brief.kind === 'return' ? $t('Später') : $t('Los geht’s') }}</button>
      </div>
      <small v-if="brief.kind === 'return'" class="fine">{{ $t(`Seit deinem letzten Besuch: ${fmtDur(Date.now() - (player?.returnPack?.since ?? Date.now()))}`) }}</small>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 27; display: flex; align-items: center; justify-content: center; padding: 10px; background: rgba(2,4,14,0.66); backdrop-filter: blur(6px); }
.modal { position: relative; width: min(440px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 18px 20px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,28,64,0.92), rgba(8,10,26,0.95)); backdrop-filter: blur(18px) saturate(1.5); border: 1px solid var(--line-strong); box-shadow: 0 18px 50px rgba(0,0,0,0.45);
  animation: rise .35s cubic-bezier(.2,.8,.3,1); }
@keyframes rise { from { opacity: 0; transform: translateY(10px); } }
.x { position: absolute; top: 10px; right: 10px; background: none !important; border: 0 !important; box-shadow: none !important; color: #dfe7ff !important; }
header { display: flex; gap: 12px; align-items: center; margin: 0 28px 10px 0; }
h2 { margin: 0; font-family: var(--display); font-size: 18px; color: var(--mint); }
header small { color: var(--muted); font-size: 12px; }
.para { margin: 0 0 8px; font-size: 13.5px; line-height: 1.5; }
.list { margin: 0 0 10px; padding-left: 18px; font-size: 12.5px; color: var(--muted); display: grid; gap: 4px; }
.gift { margin: 0 0 10px; padding: 8px 10px; border-radius: 12px; font-size: 12.5px; color: var(--gold); border: 1px solid rgba(255,215,106,0.3); background: rgba(255,215,106,0.07); }
.err { color: #ff8a8a; font-size: 12px; margin: 0 0 8px; }
.acts { display: flex; gap: 8px; flex-wrap: wrap; }
.acts button { flex: 1 1 130px; min-height: 40px; border-radius: 12px !important; }
.fine { display: block; margin-top: 8px; color: var(--muted); font-size: 11px; }
@media (max-height: 520px) { .modal { padding: 12px 16px; } header { margin-bottom: 6px; } }
@media (prefers-reduced-motion: reduce) { .modal { animation: none; } }
</style>
