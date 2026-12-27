<script setup lang="ts">
// Tauchgänge: der Wal taucht in einen Riss und kämpft sich mit seinen Begleitern durch mehrere Akte.
import { computed, onMounted, ref, watch } from 'vue'
import { Waves, X, Shield, HeartPulse, Swords, Eye, Sparkles, Bot, LogOut, Trophy, Users, Gem, HelpCircle, ChevronLeft, ChevronRight, BookOpen, Lightbulb, Map as MapIcon, Target, Compass } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt } from '../format'
import { t, intlLocale } from '../i18n'
import { BERUFUNGEN, type BerufungKey } from '../shared/berufung'
import {
  CARDS, ABILITY, MECH_NAME, MECH_TIP, ROLE_NAME, BERUFUNG_ROLE, DIVE_MAX_PER_DAY, DIVE_MIN_HERZ, FOES, FOE_ORDER, FX_NAME, RIFT_EVENTS, autopilot, buildPruefungParty, powerMult, usedBefore, diveDef,
  foeOf, foeFirstDepth, foeIntent, foesSeen, forecast, lossTip, zoneOf, eventOption,
  type DiveState, type Role, type Slot, type ActDef,
} from '../shared/dungeon'
import { herzGateOn, herzMarken } from '../shared/herzgate'
import { ZEICHEN_SLOTS, SLOT_NAME, SLOT_EFFECT, RARITY, zeichenName, type ZeichenSet } from '../shared/walzeichen'
import { isBerufung } from '../shared/berufung'
import type { PlayerState } from '../shared/economy'
const props = defineProps<{ live: PlayerState; dive?: DiveState | null; berufung?: BerufungKey | null; diveDay?: { day: string; n: number } | null; marken?: number; diveBest?: number; tester?: boolean; now: number; myId: string; myName: string; today: string
  /** Angelegte Walzeichen (wirken nur im Riss). */
  zeichen?: ZeichenSet | null }>()
const emit = defineEmits<{ close: [] }>()
const ICON: Record<Role, typeof Shield> = { waechter: Shield, heiler: HeartPulse, schaden: Swords, seher: Eye }
const busy = ref(false)
const error = ref('')
const herz = computed(() => props.live.buildings.nervenzentrum)
// Tiefe wählen: höchstens eine Tiefe unter der besten. Der Gegner wächst mit deiner Flottenstärke mit.
const best = computed(() => props.diveBest ?? 0)
const depthSel = ref(Math.max(1, (props.diveBest ?? 0) + 1))
watch(best, (b, o) => { if (depthSel.value === (o ?? 0) + 1 || depthSel.value > b + 1) depthSel.value = b + 1 })
const pm = computed(() => powerMult(props.live.ships, herz.value))
const gate = computed(() => herzGateOn(props.tester))
const needMarken = computed(() => herzMarken(herz.value + 1))
const prevDef = computed(() => diveDef(depthSel.value, pm.value))
const def = computed(() => (props.dive?.def?.acts?.length ? props.dive.def : prevDef.value))
const running = computed(() => !!props.dive && props.dive.over == null && props.dive.until > props.now)
const finished = computed(() => !!props.dive && !running.value)
const left = computed(() => Math.max(0, DIVE_MAX_PER_DAY - (props.diveDay?.day === props.today ? props.diveDay.n : 0)))
// Im Tauchgang zählt die Rolle, mit der man eingetaucht ist (auch wenn die Berufung inzwischen anders ist)
const myRole = computed<Role | null>(() => (props.dive && props.dive.over == null ? props.dive.slots.find((s) => s.id === props.myId)?.role : null) ?? (props.berufung ? BERUFUNG_ROLE[props.berufung] : null))
// Herde: Das Echo eines Mitglieds kann einen Kommandanten ersetzen (kämpft mit Autopilot, bekommt die Hälfte der Marken)
type Ally = { uid: string; name: string; berufung: string | null; herz: number; pm: number; why: string | null }
const allies = ref<Ally[]>([])
const allySel = ref('')
const ally = computed(() => allies.value.find((a) => a.uid === allySel.value && !a.why) ?? null)
const allyRole = computed<Role | null>(() => (ally.value?.berufung && isBerufung(ally.value.berufung) ? BERUFUNG_ROLE[ally.value.berufung] : null))
const zeichenList = computed(() => ZEICHEN_SLOTS.map((sl) => ({ sl, z: props.zeichen?.[sl] ?? null })))
async function loadAllies() { try { allies.value = (await api.diveAllies()).data.allies } catch { allies.value = [] } }
onMounted(() => { if (props.berufung) loadAllies() })
// Vorschau der Gruppe vor dem Eintauchen
const preview = computed<Slot[]>(() => {
  if (!props.berufung) return []
  const p = buildPruefungParty({ uid: props.myId, name: props.myName, berufung: props.berufung, ships: props.live.ships, herz: herz.value, zeichen: props.zeichen ?? null })
  return p.map((s) => (allyRole.value && s.role === allyRole.value && s.npc && ally.value ? { ...s, id: ally.value.uid, name: ally.value.name, npc: false } : s))
})
const slots = computed<Slot[]>(() => running.value ? props.dive!.slots : finished.value ? props.dive!.slots : preview.value)
const actIdx = computed(() => props.dive?.act ?? 0)
const act = computed(() => def.value.acts[Math.min(actIdx.value, def.value.acts.length - 1)])
const rec = computed(() => (myRole.value ? autopilot(myRole.value, act.value, actIdx.value) : null))
const card = ref('')
const ability = ref(false)
watch([() => props.dive?.act, running], () => { card.value = rec.value?.card ?? ''; ability.value = false }, { immediate: true })
const abilityUsed = computed(() => !!myRole.value && !!props.dive && usedBefore(def.value, actIdx.value, props.dive.used).includes(myRole.value))
const mins = computed(() => Math.max(0, Math.ceil(((props.dive?.until ?? 0) - props.now) / 60000)))
const last = computed(() => props.dive?.acts.at(-1) ?? null)
const maxDmg = (a: NonNullable<typeof last.value>) => Math.max(1, ...a.stats.map((s) => Math.max(s.dmg, s.heal)))
const nameOf = (id: string, a: DiveState['slots']) => a.find((s) => s.id === id)?.name ?? id
const roleOf = (id: string, a: DiveState['slots']) => a.find((s) => s.id === id)?.role ?? 'schaden'
const pct = (s: Slot) => Math.max(0, Math.min(100, Math.round((s.hull / s.maxHull) * 100)))
const foeImg = (a: Pick<ActDef, 'name'>) => `/img/dive/${foeOf(a).img}.webp`

// ── Erklärung: Rundgang beim ersten Mal, danach jederzeit über „So funktioniert's“ ──
const HELP: { icon: typeof Waves; title: string; text: string }[] = [
  { icon: Waves, title: 'Was ist ein Tauchgang?', text: 'Dein Wal taucht in den Riss, einen Spalt im All voller Brut. Dort kämpft deine Gruppe Akt für Akt gegen Gegner. Du verlierst keine Schiffe, und dein Wal ist im Riss unsichtbar. Verlierst du, kostet es nur einen Versuch.' },
  { icon: MapIcon, title: 'Tiefen und Akte', text: 'Jede Tiefe hat 3 bis 8 Akte mit je einem Gegner. Zwischen den Akten erholt sich die Gruppe etwas, und ein kleines Ereignis lässt dich wählen. Du darfst immer nur eine Tiefe über deiner besten antreten. Jede Tiefe ist schwerer, und die Zone wechselt von der Randzone bis zum Abgrund.' },
  { icon: Shield, title: 'Deine Rolle, Karten und Fähigkeit', text: 'Du spielst die Rolle deiner Berufung: Wächter ziehen Treffer auf sich, Heiler halten alle am Leben, Schaden erledigt den Gegner, Seher decken Schwächen auf. Die anderen Plätze übernehmen Kommandanten. Vor jedem Akt wählst du eine Karte (sie wirkt den ganzen Akt) und entscheidest, ob du deine Fähigkeit zündest. Sie gibt es nur einmal und sie lädt nach einigen Akten wieder auf. Der Autopilot spielt für dich, wenn du unsicher bist.' },
  { icon: Users, title: 'Das Echo der Herde', text: 'Ein Herdenmitglied mit anderer Rolle kann als Echo mittauchen. Es kämpft mit dem Autopiloten auf dem Platz seiner Rolle und bekommt bei einem Sieg die Hälfte der Tiefenmarken. Jedes Mitglied kann zweimal am Tag mittauchen.' },
  { icon: Trophy, title: 'Belohnungen und täglich wiederkommen', text: 'Siege bringen Tiefenmarken, Chronit und manchmal ein Walzeichen, das nur im Riss wirkt. Tiefenmarken brauchst du ab Kolossherz 8 für den Ausbau des Kolossherzens. Es gibt zwei Tauchgänge pro Tag. Wer täglich taucht, kommt Tiefe um Tiefe voran, füllt das Gegner-Lexikon und findet bessere Zeichen.' },
]
const introKey = 'km-dive-intro'
const seenIntro = () => { try { return localStorage.getItem(introKey) === '1' } catch { return true } }
const showHelp = ref(!seenIntro())
const helpStep = ref(0)
function openHelp() { helpStep.value = 0; showHelp.value = true }
function closeHelp() { showHelp.value = false; try { localStorage.setItem(introKey, '1') } catch { /* egal */ } }

// ── Tiefenkarte, Zone, Lexikon, Prognose ──
const zone = computed(() => zoneOf(running.value || finished.value ? def.value.depth : depthSel.value))
const mapNodes = computed(() => {
  const d = props.dive
  const wins = d ? d.acts.filter((a) => a.won).length : 0
  return def.value.acts.map((a, i) => ({ a, i,
    state: (running.value || finished.value) && i < wins ? 'done' : running.value && i === actIdx.value ? 'cur' : finished.value && d && d.over === 'lost' && i === d.acts.length - 1 ? 'fail' : 'todo' }))
})
const showDex = ref(false)
const seen = computed(() => new Set(foesSeen(best.value)))
const dex = computed(() => FOE_ORDER.map((n) => ({ f: FOES[n], on: seen.value.has(n), from: foeFirstDepth(n) })))
const fc = computed(() => (preview.value.length ? forecast(prevDef.value, preview.value) : null))
const fcText = computed(() => {
  const f = fc.value
  if (!f) return ''
  return f.won ? t('Der Autopilot allein käme bis ans Ende. Mit eigenen Befehlen wird es sicherer.') : t(`Der Autopilot allein käme bis Akt ${f.reached + 1} von ${f.total}. Eigene Befehle und Ereignisse machen den Unterschied.`)
})
const fcClass = computed(() => (fc.value?.won ? 'ok' : 'warn'))

// ── Ereignis zwischen den Akten ──
const evSel = ref('a')
const ev = computed(() => (running.value && props.dive?.event ? RIFT_EVENTS.find((e) => e.key === props.dive!.event) ?? null : null))
watch(() => props.dive?.event, () => { evSel.value = 'a' })
const evOf = (k?: { key: string; opt: string }) => { const e = k ? RIFT_EVENTS.find((x) => x.key === k.key) : null; return e ? { e, o: eventOption(e, k!.opt) } : null }
const lastEv = computed(() => evOf(last.value?.event))
const intent = computed(() => foeIntent(act.value))
// Warum diese Karte empfohlen wird (am Moment der Entscheidung)
const recWhy = computed(() => {
  const r = rec.value, m = act.value.mech
  if (!r || !myRole.value) return ''
  if (myRole.value === 'schaden') return m.includes('larven') ? 'Larven setzen dem Heiler zu: Fokus Larven nimmt den Druck.' : 'Mehr Schaden auf den Gegner bringt den Kampf früher zum Ende.'
  if (myRole.value === 'waechter') return act.value.atk >= 280 ? 'Der Gegner schlägt hart zu: Schildwall spart Hülle.' : 'Provokation hält alle Treffer bei dir.'
  if (myRole.value === 'heiler') return m.includes('gift') || m.includes('larven') ? 'Schaden trifft alle: Dauerheilung gleicht ihn aus.' : 'Notfallreparatur hilft dem Schwächsten.'
  return 'Ab Runde 2 nimmt der Gegner deutlich mehr Schaden.'
})
const abilityHint = computed(() => {
  const u = def.value.recharge >= 99 ? t('Auf dieser Tiefe nur einmal pro Lauf.') : t(`Lädt nach ${def.value.recharge} Akten wieder auf.`)
  return u
})
const fxList = computed(() => Object.entries(last.value?.fx ?? {}).filter(([, v]) => v > 0).map(([k, v]) => ({ k, v })))

// ── Ergebnis ──
const summary = computed(() => {
  const d = props.dive
  if (!d || !d.acts.length) return null
  const tot = new Map<string, { dmg: number; heal: number; taken: number }>()
  for (const a of d.acts) for (const s of a.stats) { const x = tot.get(s.id) ?? { dmg: 0, heal: 0, taken: 0 }; x.dmg += s.dmg; x.heal += s.heal; x.taken += s.taken; tot.set(s.id, x) }
  const arr = [...tot.entries()].map(([id, v]) => ({ id, ...v }))
  const top = (key: 'dmg' | 'heal' | 'taken') => arr.slice().sort((a, b) => b[key] - a[key])[0]
  const rounds = d.acts.reduce((s, a) => s + a.rounds, 0)
  return { rounds, dmg: top('dmg'), heal: top('heal'), taken: top('taken'), total: arr.reduce((s, x) => s + x.dmg, 0) }
})
const tip = computed(() => {
  const d = props.dive
  if (!d || d.over !== 'lost' || !last.value) return ''
  const a = d.def?.acts?.[d.acts.length - 1]
  return a ? lossTip(a, last.value) : ''
})

async function start(depth = depthSel.value) {
  busy.value = true; error.value = ''
  try { await api.startDive({ depth, ...(ally.value ? { ally: ally.value.uid } : {}) }); depthSel.value = depth } catch (e) { error.value = failMsg(e); loadAllies() } finally { busy.value = false }
}
async function go(auto: boolean) {
  busy.value = true; error.value = ''
  try {
    const n0 = props.dive?.acts.length ?? 0
    const choice = ev.value ? { choice: evSel.value } : {}
    const r = (await api.diveAct(auto ? { auto: true, act: actIdx.value, ...choice } : { act: actIdx.value, orders: { card: card.value, ability: ability.value }, ...choice })).data
    // Erst weiter, wenn der neue Stand da ist, damit kein zweiter Klick den alten Akt erneut sendet
    for (let i = 0; i < 30 && (props.dive?.acts.length ?? 0) <= n0; i++) await new Promise((res) => setTimeout(res, 100))
    if (r.over === 'won') toast('🌊 Tiefe geschafft', 'Dein Wal taucht wieder auf.', 'epic', 4500)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function leave() {
  busy.value = true; error.value = ''
  try { await api.leaveDive() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const overText = computed(() => ({ won: t('Geschafft! Du bist wieder aufgetaucht.'), lost: t('Die Gruppe ist gefallen. Das kostet keine Schiffe. Ein Versuch zählt aber für das Tageslimit.'), left: t('Du bist früher aufgetaucht.'), timeout: t('Die Zeit im Riss ist abgelaufen. Dein Wal ist wieder aufgetaucht.') } as Record<string, string>)[props.dive?.over ?? 'timeout'] ?? '')
</script>
<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal dive">
      <button class="x" :title="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><Waves :size="20" /> {{ $t('Tauchgänge') }} <button v-if="berufung && !showHelp" class="ghost helpbtn" :title="$t('Kurze Erklärung: Tiefen, Rollen, Belohnungen')" @click="openHelp"><HelpCircle :size="15" /> {{ $t('So funktioniert’s') }}</button></h2>
      <div class="rift" :class="['z-' + zone.key, { deep: running }]" :style="{ backgroundImage: `url(/img/dive/${zone.key}.webp)` }" aria-hidden="true"><i /><i /><i /></div>
      <div v-if="berufung" class="zone"><b>{{ $t(zone.name) }}</b><span>{{ $t(zone.lore) }}</span></div>
      <p v-if="berufung" class="zintro">{{ $t(zone.intro) }}</p>
      <p v-if="!berufung" class="empty">{{ $t('Wähle zuerst im Genom-Tab eine Berufung für deinen Wal. Sie bestimmt deine Rolle im Riss.') }}</p>
      <template v-else>
        <!-- Rundgang / Hilfe -->
        <section v-if="showHelp" class="help" aria-live="polite">
          <div class="hstep">
            <span class="hic"><component :is="HELP[helpStep].icon" :size="22" /></span>
            <div><h3>{{ helpStep + 1 }}/{{ HELP.length }} · {{ $t(HELP[helpStep].title) }}</h3><p>{{ $t(HELP[helpStep].text) }}</p></div>
          </div>
          <div class="hnav">
            <button class="ghost" :disabled="helpStep <= 0" @click="helpStep--"><ChevronLeft :size="15" /> {{ $t('Zurück') }}</button>
            <span class="dots"><i v-for="(_, i) in HELP" :key="i" :class="{ on: i === helpStep }" @click="helpStep = i" /></span>
            <button v-if="helpStep < HELP.length - 1" class="go small" @click="helpStep++">{{ $t('Weiter') }} <ChevronRight :size="15" /></button>
            <button v-else class="go small" @click="closeHelp">{{ $t('Verstanden') }}</button>
          </div>
          <button v-if="helpStep < HELP.length - 1" class="link" @click="closeHelp">{{ $t('Überspringen') }}</button>
        </section>

        <header class="sub">
          <b>{{ $t(def.name) }}</b>
          <span v-if="running" class="chip live">{{ $t(`Im Riss · noch ${mins} Min.`) }}</span>
          <span v-else class="chip">{{ $t(`Heute noch ${left} von ${DIVE_MAX_PER_DAY}`) }}</span>
          <span v-if="marken" class="chip">{{ $t(`Tiefenmarken ${fmt(marken)}`) }}</span>
        </header>
        <p class="lore">{{ $t(def.lore) }}</p>

        <!-- Tiefenkarte: Weg durch die Akte -->
        <ol class="path" :aria-label="$t('Weg durch die Akte')">
          <li v-for="n in mapNodes" :key="n.i" :class="['node', n.state]" :title="$t(n.a.name)">
            <span class="pic"><img :src="foeImg(n.a)" alt="" width="40" height="40" loading="lazy" decoding="async" /></span>
            <small>{{ n.i + 1 }}</small>
          </li>
        </ol>

        <section class="party">
          <div v-for="s in slots" :key="s.id" :class="['pc', s.role, { me: s.id === myId, down: !s.alive }]">
            <span class="ic"><component :is="ICON[s.role]" :size="18" /></span>
            <b>{{ s.id === myId ? $t(`${s.name} (du)`) : s.name }}</b>
            <small v-if="!s.npc && s.id !== myId" class="echo">{{ $t('Echo aus der Herde') }}</small>
            <em>{{ $t(ROLE_NAME[s.role]) }}</em>
            <div class="bar"><i :style="{ width: (running || finished ? pct(s) : 100) + '%' }" /></div>
          </div>
        </section>

        <!-- Vor dem Eintauchen -->
        <section v-if="!running && !finished" class="start">
          <p v-html="$tr(`Dein Wal taucht mit den Kommandanten Saia, Brak, Kira und Tamsin ein, oder mit dem Echo eines Herdenmitglieds. Du spielst als <b>${myRole ? ROLE_NAME[myRole] : ''}</b> (${berufung ? BERUFUNGEN[berufung].name : ''}). Je schwerer die Stufe, desto mehr Akte und desto länger der Lauf. Du verlierst keine Schiffe, und dein Wal ist im Riss unsichtbar.`)" />
          <div class="depth">
            <div class="dsel"><button class="step" :disabled="busy || depthSel <= 1" @click="depthSel--">−</button><span class="dv"><small>{{ $t('Tiefe') }}</small><b>{{ depthSel }}</b></span><button class="step" :disabled="busy || depthSel >= best + 1" @click="depthSel++">+</button></div>
            <ul class="dinfo">
              <li v-html="$tr(`<b>${def.acts.length}</b> Akte`)" />
              <li v-html="$tr(depthSel <= best ? 'Gegner: <b>bekannt</b>, passend zu deiner Flottenstärke' : 'Gegner: <b>neu</b>, passend zu deiner Flottenstärke')" />
              <li>{{ $t(`Belohnung: ${depthSel > best ? def.reward.marken : depthSel === best ? def.reward.marken : Math.max(1, Math.floor(def.reward.marken / 3))} Tiefenmarken`) }}<template v-if="depthSel > best"> · {{ $t(`${def.reward.chronit} Chronit`) }}<template v-if="def.reward.titel"> · {{ $t(`Titel „${def.reward.titel}“`) }}</template></template></li>
              <li class="hint" v-html="$tr(`Tiefste bestandene Tiefe: <b>${best || '–'}</b>. Jede Tiefe ist schwerer, und es geht beliebig weiter.`)" />
            </ul>
            <p v-if="fc" :class="['fc', fcClass]"><Compass :size="14" /> {{ fcText }}</p>
            <div v-if="allies.length" class="allies">
              <span class="ah"><Users :size="14" /> {{ $t('Mit der Herde tauchen') }}</span>
              <label :class="['al', { on: !allySel }]"><input v-model="allySel" type="radio" value="" /> {{ $t('Nur Kommandanten') }}</label>
              <label v-for="a in allies" :key="a.uid" :class="['al', { on: allySel === a.uid, off: !!a.why }]" :title="a.why ? $t(a.why) : ''">
                <input v-model="allySel" type="radio" :value="a.uid" :disabled="!!a.why" />
                <b>{{ a.name }}</b>
                <small v-if="a.why">{{ $t(a.why) }}</small>
                <small v-else-if="a.berufung && isBerufung(a.berufung)">{{ $t(`${ROLE_NAME[BERUFUNG_ROLE[a.berufung]]} · Kolossherz ${a.herz} · Stärke ${a.pm.toLocaleString(intlLocale())}`) }}</small>
              </label>
              <small class="hint">{{ $t('Das Echo kämpft mit dem Autopiloten auf dem Platz seiner Rolle und bekommt bei einem Sieg die Hälfte deiner Tiefenmarken. Jedes Mitglied kann zweimal am Tag mittauchen.') }}</small>
            </div>
            <button class="go big" :disabled="busy || left <= 0 || herz < DIVE_MIN_HERZ" @click="start()"><Waves :size="17" /> {{ $t(`In Tiefe ${depthSel} eintauchen`) }}</button>
          </div>
          <!-- Was erwartet mich? Gegner der Tiefe -->
          <div class="foes">
            <span class="ah"><Target :size="14" /> {{ $t('Gegner in dieser Tiefe') }}</span>
            <div class="fl">
              <div v-for="(a, i) in def.acts" :key="i" class="fo">
                <img :src="foeImg(a)" alt="" width="52" height="52" loading="lazy" decoding="async" />
                <span><b>{{ $t(a.name) }}</b><small>{{ $t(foeOf(a).tag) }}</small></span>
              </div>
            </div>
          </div>
          <div class="zeichen">
            <span class="ah"><Gem :size="14" /> {{ $t('Walzeichen') }} <small>{{ $t('wirken nur im Riss') }}</small></span>
            <div class="zs">
              <div v-for="x in zeichenList" :key="x.sl" class="z" :style="x.z ? { '--zc': RARITY[x.z.rarity].color } : {}">
                <b>{{ $t(SLOT_NAME[x.sl]) }}</b>
                <small v-if="x.z">{{ $t(`${RARITY[x.z.rarity].name} · +${x.z.pct} % ${SLOT_EFFECT[x.sl]}`) }}</small>
                <small v-else>{{ $t(`leer · ${SLOT_EFFECT[x.sl]}`) }}</small>
              </div>
            </div>
            <small class="hint">{{ $t('Jeder Sieg kann ein Zeichen bringen, tiefer öfter und seltener. Ein selteneres ersetzt das alte, ein schwächeres wird zu Tiefenmarken.') }}</small>
          </div>
          <div v-if="gate" class="herzgate">
            <span>{{ $t(`Nächstes Kolossherz (Stufe ${herz + 1})`) }}</span>
            <b v-if="needMarken > 0">{{ $t(`${fmt(marken ?? 0)} / ${fmt(needMarken)} Tiefenmarken`) }}</b><b v-else>{{ $t('keine Tiefenmarken nötig') }}</b>
            <div v-if="needMarken > 0" class="bar"><i :style="{ width: Math.min(100, ((marken ?? 0) / needMarken) * 100) + '%' }" /></div>
            <small>{{ $t('Ab Kolossherz 8 braucht jeder Ausbau des Kolossherzens Tiefenmarken. Du bekommst sie nur im Riss.') }}</small>
          </div>
          <!-- Lexikon -->
          <button class="ghost dexbtn" @click="showDex = !showDex"><BookOpen :size="15" /> {{ $t(`Gegner-Lexikon (${seen.size} von ${FOE_ORDER.length})`) }}</button>
          <div v-if="showDex" class="dex">
            <div v-for="d in dex" :key="d.f.key" :class="['dx', { off: !d.on }]">
              <img :src="`/img/dive/${d.f.img}.webp`" alt="" width="64" height="64" loading="lazy" decoding="async" />
              <b>{{ d.on ? $t(d.f.name) : '???' }}</b>
              <small>{{ d.on ? $t(d.f.tag) : $t(`Taucht ab Tiefe ${d.from ?? '?'} auf`) }}</small>
              <template v-if="d.on"><small v-for="(l, i) in d.f.lore" :key="'dl' + i" class="flore">{{ $t(l) }}</small></template>
            </div>
          </div>
          <p v-if="left <= 0" class="hint">{{ $t('Für heute sind die Tauchgänge aufgebraucht.') }}</p>
        </section>

        <!-- Letzter Akt -->
        <section v-if="last && dive" class="res">
          <h3><img class="mini" :src="foeImg({ name: last.actName })" alt="" width="28" height="28" /> {{ $t(last.actName) }} · <span :class="last.won ? 'win' : 'lose'">{{ last.won ? $t('Sieg') : $t('Niederlage') }}</span> {{ $t(`nach ${last.rounds} Runden`) }}</h3>
          <p v-if="lastEv" class="evdone"><Sparkles :size="13" /> {{ $t(lastEv.e.name) }}: {{ $t(lastEv.o.name) }}</p>
          <ol class="log"><li v-for="(l, i) in last.log" :key="i" :style="{ '--i': i }">{{ $t(l) }}</li></ol>
          <div v-if="fxList.length" class="fx">
            <span class="ah">{{ $t('Das haben die Befehle bewirkt') }}</span>
            <ul><li v-for="x in fxList" :key="x.k"><b>{{ fmt(x.v) }}</b> {{ $t(FX_NAME[x.k] ?? x.k) }}</li></ul>
          </div>
          <div class="stats">
            <div v-for="s in last.stats" :key="s.id" class="st">
              <span class="nm"><component :is="ICON[roleOf(s.id, dive.slots)]" :size="13" /> {{ nameOf(s.id, dive.slots) }}</span>
              <span class="b"><i class="d" :style="{ width: (s.dmg / maxDmg(last) * 100) + '%' }" /><i v-if="s.heal" class="h" :style="{ width: (s.heal / maxDmg(last) * 100) + '%' }" /></span>
              <span class="v">{{ fmt(s.dmg) }}<template v-if="s.heal"> · +{{ fmt(s.heal) }}</template></span>
            </div>
          </div>
        </section>

        <!-- Nächster Akt -->
        <section v-if="running && myRole" class="brief">
          <!-- Ereignis zwischen den Akten -->
          <div v-if="ev" class="event">
            <h3><Sparkles :size="15" /> {{ $t(ev.name) }}</h3>
            <p class="lore">{{ $t(ev.text) }}</p>
            <div class="eo">
              <button v-for="o in ev.options" :key="o.key" :class="['card', { on: evSel === o.key }]" :disabled="busy" @click="evSel = o.key"><b>{{ $t(o.name) }}</b><small>{{ $t(o.desc) }}</small></button>
            </div>
          </div>
          <h3>{{ $t(`Akt ${actIdx + 1} von ${def.acts.length}: ${act.name}`) }}</h3>
          <div class="foe">
            <img :src="foeImg(act)" :alt="$t(act.name)" width="112" height="112" decoding="async" />
            <div>
              <p class="lore">{{ $t(act.lore) }}</p>
              <p class="tag">{{ $t(foeOf(act).tag) }}</p>
              <p v-for="(l, i) in foeOf(act).lore" :key="'fl' + i" class="flore">{{ $t(l) }}</p>
              <ul class="intent"><li v-for="(l, i) in intent" :key="i">{{ $t(l) }}</li></ul>
            </div>
          </div>
          <ul v-if="act.mech.length" class="mech"><li v-for="m in act.mech" :key="m" :title="$t(MECH_TIP[m])"><b>⚠ {{ $t(MECH_NAME[m]) }}</b><small><Lightbulb :size="11" /> {{ $t(MECH_TIP[m]) }}</small></li></ul>
          <div class="cards">
            <button v-for="c in CARDS[myRole]" :key="c.key" :class="['card', { on: card === c.key }]" :disabled="busy" :title="$t(c.desc)" @click="card = c.key">
              <b>{{ $t(c.name) }}</b><small>{{ $t(c.desc) }}</small>
              <span v-if="rec && rec.card === c.key" class="rec">{{ $t('Empfohlen') }}</span>
            </button>
          </div>
          <p v-if="recWhy" class="why"><Lightbulb :size="12" /> {{ $t('Empfehlung:') }} {{ $t(recWhy) }}</p>
          <label :class="['abil', { off: abilityUsed }]" :title="$t(ABILITY[myRole].desc)"><input v-model="ability" type="checkbox" :disabled="busy || abilityUsed"> <Sparkles :size="14" /> <b>{{ $t(ABILITY[myRole].name) }}</b> <small>{{ abilityUsed ? $t('(schon benutzt)') : $t(ABILITY[myRole].desc) }} {{ abilityHint }}</small></label>
          <div class="acts">
            <button class="go" :disabled="busy || !card" @click="go(false)">{{ $t('Los') }}</button>
            <button class="ghost" :disabled="busy" :title="$t('Der Autopilot spielt diesen Akt für dich')" @click="go(true)"><Bot :size="15" /> {{ $t('Autopilot') }}</button>
            <button class="ghost out" :disabled="busy" @click="leave"><LogOut :size="15" /> {{ $t('Auftauchen') }}</button>
          </div>
        </section>

        <!-- Ende -->
        <section v-if="finished && dive" class="end">
          <p :class="['verdict', dive.over]">{{ overText }}</p>
          <div v-if="dive.acts.length" class="recap">
            <div v-for="(a, i) in dive.acts" :key="i" class="rr"><img :src="foeImg({ name: a.actName })" alt="" width="30" height="30" loading="lazy" /><span>{{ $t(a.actName) }}</span><em :class="a.won ? 'win' : 'lose'">{{ a.won ? $t('Sieg') : $t('Niederlage') }}</em><small>{{ $t(`${a.rounds} Runden`) }}</small></div>
          </div>
          <ul v-if="summary" class="mvp">
            <li><Swords :size="13" /> {{ $t('Meister Schaden:') }} <b>{{ nameOf(summary.dmg.id, dive.slots) }}</b> · {{ fmt(summary.dmg.dmg) }}</li>
            <li v-if="summary.heal.heal > 0"><HeartPulse :size="13" /> {{ $t('Meister Heilung:') }} <b>{{ nameOf(summary.heal.id, dive.slots) }}</b> · {{ fmt(summary.heal.heal) }}</li>
            <li><Shield :size="13" /> {{ $t('Hat am meisten eingesteckt:') }} <b>{{ nameOf(summary.taken.id, dive.slots) }}</b> · {{ fmt(summary.taken.taken) }}</li>
          </ul>
          <p v-if="tip" class="why lose"><Lightbulb :size="13" /> {{ $t(tip) }}</p>
          <p v-if="dive.reward" class="reward"><Trophy :size="15" /> {{ $t(`+${dive.reward.marken} Tiefenmarken`) }}<template v-if="dive.reward.chronit"> · {{ $t(`+${dive.reward.chronit} Chronit`) }}</template><template v-if="dive.reward.titel"> · {{ $t(`Titel „${dive.reward.titel}“ freigeschaltet`) }}</template></p>
          <p v-if="dive.reward?.zeichen" class="found" :style="{ '--zc': RARITY[dive.reward.zeichen.rarity].color }"><Gem :size="15" /> {{ $t('Walzeichen gefunden:') }} <b>{{ $t(zeichenName(dive.reward.zeichen)) }}</b> ({{ $t(`+${dive.reward.zeichen.pct} % ${SLOT_EFFECT[dive.reward.zeichen.slot]}`) }}) · {{ dive.reward.zeichen.equipped ? $t('angelegt') : $t(`eingeschmolzen zu ${dive.reward.zeichen.scrap} Tiefenmarken`) }}</p>
          <p v-if="dive.ally && dive.reward?.allyMarken" class="hint">{{ $t(`${dive.ally.name} bekommt ${dive.reward.allyMarken} Tiefenmarken für die Hilfe.`) }}</p>
          <p v-if="dive.over === 'won'" class="hint">{{ $t('Morgen warten zwei neue Tauchgänge. Tiefer bedeutet mehr Marken und seltenere Zeichen.') }}</p>
          <div class="acts"><button class="go" :disabled="busy || left <= 0" @click="start(dive.depth)"><Waves :size="17" /> {{ dive.over === 'won' ? $t('Noch einmal') : $t('Nochmal versuchen') }}</button><button v-if="dive.over === 'won' && dive.depth + 1 <= best + 1" class="ghost" :disabled="busy || left <= 0" @click="start(dive.depth + 1)">{{ $t(`Tiefer: Tiefe ${dive.depth + 1}`) }}</button></div>
          <p v-if="left <= 0" class="hint">{{ $t('Für heute sind die Tauchgänge aufgebraucht.') }}</p>
        </section>
        <p v-if="error" class="err">{{ error }}</p>
      </template>
    </div>
  </div>
</template>
<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,3,10,0.7); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(680px, 100%); max-height: 100%; overflow-y: auto; overflow-x: hidden; box-sizing: border-box; padding: 16px 18px; border-radius: 20px; color: var(--text); font: 13px var(--font);
  background: linear-gradient(160deg, rgba(14,28,64,0.94), rgba(5,8,24,0.97)); border: 1px solid rgba(90,200,255,0.4); box-shadow: 0 18px 50px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08); }
.x { position: absolute; top: 10px; right: 10px; display: grid; place-items: center; width: 32px; height: 32px; padding: 0 !important; border-radius: 10px; z-index: 2; }
h2 { display: flex; align-items: center; gap: 8px; margin: 0 40px 6px 0; font-family: var(--display); color: var(--cyan); font-size: 19px; }
.beta { font: 700 10px var(--font); padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(255,215,106,0.5); color: var(--gold); }
h3 { margin: 12px 0 6px; font-family: var(--display); font-size: 14px; color: var(--gold); }
.win { color: var(--mint); } .lose { color: #ff8a8a; }
.rift { position: relative; height: 84px; margin: 4px 0 4px; border-radius: 14px; overflow: hidden; background: radial-gradient(ellipse at 50% 120%, rgba(90,200,255,0.35), rgba(120,70,255,0.18) 45%, rgba(4,6,20,0.9) 75%) center / cover; border: 1px solid rgba(90,200,255,0.25); }
.rift i { position: absolute; left: 50%; top: 50%; width: 30%; height: 160%; border-radius: 50%; border: 2px solid rgba(120,220,255,0.45); transform: translate(-50%, -50%) scale(0.4); animation: rift 4.2s linear infinite; opacity: 0; }
.rift i:nth-child(2) { animation-delay: 1.4s; border-color: rgba(190,140,255,0.5); } .rift i:nth-child(3) { animation-delay: 2.8s; }
.rift.deep i { animation-duration: 1.8s; }
@keyframes rift { 0% { transform: translate(-50%, -50%) scale(0.3); opacity: 0.9; } 100% { transform: translate(-50%, -50%) scale(2.4); opacity: 0; } }
.sub { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; }
.sub b { font-family: var(--display); }
.chip { padding: 2px 10px; border-radius: 999px; font-size: 11.5px; border: 1px solid rgba(160,190,255,0.3); color: var(--muted); }
.chip.live { color: var(--mint); border-color: rgba(125,255,176,0.5); background: rgba(125,255,176,0.08); }
.lore, .empty, .hint { color: var(--muted); margin: 6px 0; line-height: 1.45; }
.party { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 10px 0; }
.pc { display: grid; justify-items: center; gap: 2px; padding: 9px 4px 8px; border-radius: 14px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); text-align: center; min-width: 0; }
.pc b { font-size: 12px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pc em { font-style: normal; font-size: 10.5px; color: var(--muted); }
.pc .ic { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; }
.pc.waechter .ic { background: rgba(100,170,255,0.2); color: #8fc4ff; } .pc.heiler .ic { background: rgba(125,255,176,0.18); color: var(--mint); }
.pc.schaden .ic { background: rgba(255,120,120,0.18); color: #ff9a9a; } .pc.seher .ic { background: rgba(255,215,106,0.16); color: var(--gold); }
.pc.me { border-color: rgba(125,255,176,0.6); box-shadow: 0 0 14px rgba(125,255,176,0.18); } .pc.down { opacity: 0.45; }
.bar { width: 90%; height: 5px; border-radius: 3px; background: rgba(255,255,255,0.1); overflow: hidden; margin-top: 3px; } .bar i { display: block; height: 100%; background: linear-gradient(90deg, #5fe39a, #9dffcc); transition: width 0.6s; }
.start p { margin: 6px 0 10px; line-height: 1.5; }
.depth { display: grid; gap: 10px; padding: 12px; border-radius: 14px; background: rgba(255,255,255,0.04); border: 1px solid rgba(90,200,255,0.25); }
.dsel { display: flex; align-items: center; justify-content: center; gap: 16px; }
.step { width: 40px; height: 40px; border-radius: 12px !important; font-size: 20px; padding: 0 !important; display: grid; place-items: center; }
.dv { display: grid; justify-items: center; line-height: 1; } .dv small { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; } .dv b { font: 700 38px var(--display); color: var(--cyan); }
.dinfo { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 12.5px; color: var(--muted); } .dinfo b { color: var(--text); } .dinfo .hint { margin: 4px 0 0; }
.go.big { width: 100%; justify-content: center; padding: 11px 20px !important; }
.herzgate { display: grid; gap: 4px; margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: rgba(255,215,106,0.06); border: 1px solid rgba(255,215,106,0.3); font-size: 12.5px; } .herzgate b { color: var(--gold); } .herzgate small { color: var(--muted); }
.tiers { list-style: none; margin: 8px 0; padding: 0; display: grid; gap: 8px; }
.tier { display: grid; grid-template-columns: 82px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 9px 10px; border-radius: 14px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); }
.tier.pick { border-color: rgba(125,255,176,0.6); box-shadow: 0 0 14px rgba(125,255,176,0.16); }
.tier.lock { opacity: 0.6; }
.tn { font: 700 11px var(--display); text-transform: uppercase; letter-spacing: 0.06em; padding: 3px 0; text-align: center; border-radius: 8px; background: rgba(90,200,255,0.14); color: #9fe6ff; }
.t2 .tn { background: rgba(255,215,106,0.14); color: var(--gold); } .t3 .tn { background: rgba(255,110,140,0.16); color: #ff9ab0; }
.ti { display: grid; min-width: 0; } .ti b { font-size: 13px; } .ti small { color: var(--muted); font-size: 11.5px; }
.go { padding: 9px 20px !important; border-radius: 12px !important; font-weight: 700; display: inline-flex; align-items: center; gap: 7px; background: linear-gradient(135deg, #2aa8ff, #7a5cff) !important; color: #fff !important; border: 0 !important; }
.go:disabled { opacity: 0.5; }
.ghost { padding: 8px 12px !important; border-radius: 12px !important; display: inline-flex; align-items: center; gap: 6px; }
.res { margin-top: 6px; } .log { list-style: none; margin: 0; padding: 8px 10px; border-radius: 12px; background: rgba(0,0,0,0.25); border: 1px solid rgba(255,255,255,0.07); display: grid; gap: 3px; font-size: 12px; max-height: 190px; overflow-y: auto; }
.log li { opacity: 0; animation: ln 0.4s forwards; animation-delay: calc(var(--i) * 70ms); } @keyframes ln { to { opacity: 1; } }
.stats { display: grid; gap: 4px; margin-top: 8px; } .st { display: grid; grid-template-columns: 110px 1fr auto; gap: 8px; align-items: center; font-size: 11.5px; }
.st .nm { display: inline-flex; align-items: center; gap: 4px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.st .b { display: flex; height: 7px; border-radius: 4px; background: rgba(255,255,255,0.07); overflow: hidden; } .st .d { background: linear-gradient(90deg, #ff9a5a, #ffd06a); } .st .h { background: linear-gradient(90deg, #5fe39a, #9dffcc); }
.st .v { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.mech { list-style: none; margin: 6px 0; padding: 0; display: grid; gap: 3px; color: #ffd9a0; font-size: 12px; }
.cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 10px 0; }
.card { position: relative; display: grid; gap: 4px; align-content: start; text-align: left; padding: 10px 10px 12px !important; border-radius: 14px !important; background: rgba(20,26,60,0.6) !important; }
.card b { font-size: 13px; } .card small { font-size: 11px; color: var(--muted); line-height: 1.35; }
.card.on { border-color: var(--cyan) !important; box-shadow: 0 0 16px rgba(90,200,255,0.3); }
.rec { position: absolute; top: -8px; right: 8px; font-size: 10px; padding: 1px 7px; border-radius: 999px; background: rgba(125,255,176,0.2); border: 1px solid rgba(125,255,176,0.5); color: var(--mint); }
.abil { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 8px 10px; border-radius: 12px; border: 1px solid rgba(255,215,106,0.3); background: rgba(255,215,106,0.05); } .abil small { color: var(--muted); flex-basis: 100%; padding-left: 26px; } .abil.off { opacity: 0.55; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; } .out { margin-left: auto; }
.verdict { font-weight: 700; margin: 10px 0 4px; } .verdict.won { color: var(--mint); } .verdict.lost { color: #ff9a9a; }
.reward { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--gold); margin: 4px 0 10px; }
.err { color: #ff8a8a; margin: 8px 0 0; }
.echo { font-size: 10px; color: var(--mint); }
.ah { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12.5px; } .ah small { font-weight: 400; color: var(--muted); }
.allies { display: grid; gap: 5px; padding: 10px; border-radius: 12px; border: 1px solid rgba(125,255,176,0.25); background: rgba(125,255,176,0.04); }
.al { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 5px 8px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.08); cursor: pointer; font-size: 12.5px; transition: border-color .25s; }
.al small { color: var(--muted); font-size: 11px; } .al.on { border-color: rgba(125,255,176,0.6); } .al.off { opacity: 0.5; cursor: default; }
.zeichen { display: grid; gap: 6px; margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,0.035); border: 1px solid rgba(190,140,255,0.3); }
.zs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.z { --zc: rgba(255,255,255,0.18); display: grid; gap: 2px; padding: 7px 8px; border-radius: 10px; border: 1px solid var(--zc); box-shadow: inset 0 0 14px color-mix(in srgb, var(--zc) 18%, transparent); font-size: 12px; min-width: 0; }
.z small { color: var(--muted); font-size: 10.5px; }
.found { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 8px; color: var(--zc); }
.found b { color: var(--zc); }
@media (max-width: 600px) {
  .modal { padding: 14px 12px; } .party { gap: 5px; } .tier { grid-template-columns: 1fr auto; } .tn { grid-column: 1 / -1; text-align: left; padding: 3px 8px; } .cards { grid-template-columns: 1fr; } .st { grid-template-columns: 84px 1fr auto; }
  .pc b { font-size: 11px; }
  .zs { grid-template-columns: 1fr; }
}

.helpbtn { margin-left: auto; margin-right: 0; font: 600 11.5px var(--font) !important; padding: 5px 10px !important; }
.zone { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0 0 6px; font-size: 12px; color: var(--muted); } .zone b { font-family: var(--display); color: var(--cyan); font-size: 13px; }
.help { display: grid; gap: 10px; margin: 8px 0; padding: 12px 14px; border-radius: 16px; background: linear-gradient(160deg, rgba(40,70,140,0.35), rgba(20,16,50,0.55)); border: 1px solid rgba(90,200,255,0.4); }
.hstep { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 12px; align-items: start; } .hstep h3 { margin: 0 0 4px; } .hstep p { margin: 0; line-height: 1.5; }
.hic { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; background: rgba(90,200,255,0.16); color: var(--cyan); }
.hnav { display: flex; align-items: center; justify-content: space-between; gap: 8px; } .go.small { padding: 7px 14px !important; }
.dots { display: inline-flex; gap: 6px; } .dots i { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.2); cursor: pointer; transition: background .25s, transform .25s; } .dots i.on { background: var(--cyan); transform: scale(1.3); }
.link { justify-self: center; background: none !important; border: 0 !important; color: var(--muted) !important; font-size: 11.5px; text-decoration: underline; padding: 2px !important; cursor: pointer; }
.path { list-style: none; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 6px 0; padding: 0; }
.node { position: relative; display: grid; justify-items: center; gap: 1px; } .node:not(:last-child)::after { content: ''; position: absolute; left: 100%; top: 20px; width: 6px; height: 2px; background: rgba(160,190,255,0.3); }
.node .pic { display: grid; width: 42px; height: 42px; border-radius: 50%; overflow: hidden; border: 2px solid rgba(160,190,255,0.25); filter: grayscale(0.7) brightness(0.7); transition: all .3s cubic-bezier(.2,.8,.3,1); } .node img { width: 100%; height: 100%; object-fit: cover; }
.node small { font-size: 10px; color: var(--muted); }
.node.cur .pic { border-color: var(--cyan); filter: none; box-shadow: 0 0 14px rgba(90,200,255,0.55); transform: scale(1.12); }
.node.done .pic { border-color: rgba(125,255,176,0.7); filter: none; opacity: 0.8; } .node.fail .pic { border-color: #ff8a8a; filter: none; box-shadow: 0 0 12px rgba(255,100,100,0.4); }
.fc { display: flex; align-items: flex-start; gap: 6px; margin: 0 !important; font-size: 12px; } .fc.ok { color: var(--mint); } .fc.warn { color: #ffd9a0; } .fc svg { flex: none; margin-top: 2px; }
.foes { display: grid; gap: 6px; margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,0.035); border: 1px solid rgba(255,110,140,0.25); }
.fl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; } .fo { display: flex; align-items: center; gap: 8px; min-width: 0; } .fo img { border-radius: 10px; flex: none; } .fo span { display: grid; min-width: 0; } .fo b { font-size: 12px; } .fo small { color: var(--muted); font-size: 10.5px; line-height: 1.3; }
.dexbtn { margin-top: 10px; }
.dex { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; margin-top: 8px; }
.dx { display: grid; justify-items: center; gap: 2px; text-align: center; padding: 8px 6px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); } .dx img { border-radius: 12px; } .dx b { font-size: 12px; } .dx small { font-size: 10.5px; color: var(--muted); line-height: 1.3; }
.dx.off img { filter: brightness(0.12) saturate(0); } .dx.off { opacity: 0.7; }
.mini { vertical-align: middle; border-radius: 8px; margin-right: 4px; }
.evdone { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: 12px; color: var(--gold); }
.fx { margin-top: 8px; padding: 8px 10px; border-radius: 12px; background: rgba(125,255,176,0.05); border: 1px solid rgba(125,255,176,0.2); } .fx ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; font-size: 12px; color: var(--muted); } .fx b { color: var(--mint); font-variant-numeric: tabular-nums; }
.event { margin-bottom: 10px; padding: 10px 12px; border-radius: 14px; background: rgba(255,215,106,0.06); border: 1px solid rgba(255,215,106,0.35); } .event h3 { display: flex; align-items: center; gap: 6px; margin-top: 0; } .eo { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 6px; }
.foe { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 12px; align-items: start; margin: 6px 0; } .foe img { border-radius: 16px; border: 1px solid rgba(255,110,140,0.4); box-shadow: 0 0 20px rgba(255,110,140,0.2); width: 112px; height: 112px; object-fit: cover; }
.flore { display: block; margin: 3px 0 0; font-size: 11.5px; line-height: 1.45; font-style: italic; color: #b7b0d8; }
.zintro { margin: 4px 2px 8px; font-size: 12px; line-height: 1.5; font-style: italic; color: #c9c0ec; }
.foe .lore { margin-top: 0; } .tag { margin: 2px 0 6px; color: var(--gold); font-size: 12px; }
.intent { margin: 0; padding-left: 16px; display: grid; gap: 2px; font-size: 11.5px; color: var(--muted); }
.mech li { display: grid; gap: 1px; padding: 5px 8px; border-radius: 10px; background: rgba(255,170,90,0.07); } .mech small { color: var(--muted); font-size: 11px; line-height: 1.35; } .mech small svg { vertical-align: -1px; color: var(--gold); }
.why { display: flex; align-items: flex-start; gap: 6px; margin: 4px 0 8px; font-size: 12px; color: var(--mint); } .why svg { flex: none; margin-top: 2px; } .why.lose { color: #ffd9a0; }
.recap { display: grid; gap: 4px; margin: 6px 0; } .rr { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto auto; gap: 8px; align-items: center; font-size: 12px; } .rr img { border-radius: 8px; } .rr em { font-style: normal; font-size: 11px; } .rr small { color: var(--muted); }
.mvp { list-style: none; margin: 6px 0; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,0.04); display: grid; gap: 3px; font-size: 12px; color: var(--muted); } .mvp b { color: var(--text); } .mvp svg { vertical-align: -2px; }
@media (max-width: 600px) { .foe { grid-template-columns: 76px minmax(0, 1fr); } .foe img { width: 76px; height: 76px; } .fl, .eo { grid-template-columns: 1fr; } .node .pic { width: 36px; height: 36px; } .hstep { grid-template-columns: 1fr; } }
@media (max-height: 520px) { .rift { height: 44px; } .zone span { display: none; } }
</style>
