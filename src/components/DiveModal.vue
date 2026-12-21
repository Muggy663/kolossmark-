<script setup lang="ts">
// Tauchgänge: der Wal taucht in einen Riss und kämpft sich mit seinen Begleitern durch mehrere Akte.
import { computed, onMounted, ref, watch } from 'vue'
import { Waves, X, Shield, HeartPulse, Swords, Eye, Sparkles, Bot, LogOut, Trophy, Users, Gem } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt } from '../format'
import { t, intlLocale } from '../i18n'
import { BERUFUNGEN, type BerufungKey } from '../shared/berufung'
import {
  CARDS, ABILITY, MECH_NAME, ROLE_NAME, BERUFUNG_ROLE, DIVE_MAX_PER_DAY, DIVE_MIN_HERZ, autopilot, buildPruefungParty, powerMult, usedBefore, diveDef,
  type DiveState, type Role, type Slot,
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
const cardName = (r: Role, key: string) => CARDS[r].find((c) => c.key === key)?.name ?? key
async function start(depth = depthSel.value) {
  busy.value = true; error.value = ''
  try { await api.startDive({ depth, ...(ally.value ? { ally: ally.value.uid } : {}) }); depthSel.value = depth } catch (e) { error.value = failMsg(e); loadAllies() } finally { busy.value = false }
}
async function go(auto: boolean) {
  busy.value = true; error.value = ''
  try {
    const n0 = props.dive?.acts.length ?? 0
    const r = (await api.diveAct(auto ? { auto: true, act: actIdx.value } : { act: actIdx.value, orders: { card: card.value, ability: ability.value } })).data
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
      <h2><Waves :size="20" /> {{ $t('Tauchgänge') }}</h2>
      <div class="rift" :class="{ deep: running }" aria-hidden="true"><i /><i /><i /></div>
      <p v-if="!berufung" class="empty">{{ $t('Wähle zuerst im Genom-Tab eine Berufung für deinen Wal. Sie bestimmt deine Rolle im Riss.') }}</p>
      <template v-else>
        <header class="sub">
          <b>{{ $t(def.name) }}</b>
          <span v-if="running" class="chip live">{{ $t(`Im Riss · noch ${mins} Min.`) }}</span>
          <span v-else class="chip">{{ $t(`Heute noch ${left} von ${DIVE_MAX_PER_DAY}`) }}</span>
          <span v-if="marken" class="chip">{{ $t(`Tiefenmarken ${fmt(marken)}`) }}</span>
        </header>
        <p class="lore">{{ $t(def.lore) }}</p>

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
          <p v-if="left <= 0" class="hint">{{ $t('Für heute sind die Tauchgänge aufgebraucht.') }}</p>
        </section>

        <!-- Letzter Akt -->
        <section v-if="last && dive" class="res">
          <h3>{{ $t(last.actName) }} · <span :class="last.won ? 'win' : 'lose'">{{ last.won ? $t('Sieg') : $t('Niederlage') }}</span> {{ $t(`nach ${last.rounds} Runden`) }}</h3>
          <ol class="log"><li v-for="(l, i) in last.log" :key="i" :style="{ '--i': i }">{{ $t(l) }}</li></ol>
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
          <h3>{{ $t(`Akt ${actIdx + 1} von ${def.acts.length}: ${act.name}`) }}</h3>
          <p class="lore">{{ $t(act.lore) }}</p>
          <ul v-if="act.mech.length" class="mech"><li v-for="m in act.mech" :key="m">⚠ {{ $t(MECH_NAME[m]) }}</li></ul>
          <div class="cards">
            <button v-for="c in CARDS[myRole]" :key="c.key" :class="['card', { on: card === c.key }]" :disabled="busy" @click="card = c.key">
              <b>{{ $t(c.name) }}</b><small>{{ $t(c.desc) }}</small>
              <span v-if="rec && rec.card === c.key" class="rec">{{ $t('Empfohlen') }}</span>
            </button>
          </div>
          <label :class="['abil', { off: abilityUsed }]"><input v-model="ability" type="checkbox" :disabled="busy || abilityUsed"> <Sparkles :size="14" /> <b>{{ $t(ABILITY[myRole].name) }}</b> <small>{{ abilityUsed ? $t('(schon benutzt)') : $t(ABILITY[myRole].desc) }}</small></label>
          <div class="acts">
            <button class="go" :disabled="busy || !card" @click="go(false)">{{ $t('Los') }}</button>
            <button class="ghost" :disabled="busy" :title="$t('Der Autopilot spielt diesen Akt für dich')" @click="go(true)"><Bot :size="15" /> {{ $t('Autopilot') }}</button>
            <button class="ghost out" :disabled="busy" @click="leave"><LogOut :size="15" /> {{ $t('Auftauchen') }}</button>
          </div>
        </section>

        <!-- Ende -->
        <section v-if="finished && dive" class="end">
          <p :class="['verdict', dive.over]">{{ overText }}</p>
          <p v-if="dive.reward" class="reward"><Trophy :size="15" /> {{ $t(`+${dive.reward.marken} Tiefenmarken`) }}<template v-if="dive.reward.chronit"> · {{ $t(`+${dive.reward.chronit} Chronit`) }}</template><template v-if="dive.reward.titel"> · {{ $t(`Titel „${dive.reward.titel}“ freigeschaltet`) }}</template></p>
          <p v-if="dive.reward?.zeichen" class="found" :style="{ '--zc': RARITY[dive.reward.zeichen.rarity].color }"><Gem :size="15" /> {{ $t('Walzeichen gefunden:') }} <b>{{ $t(zeichenName(dive.reward.zeichen)) }}</b> ({{ $t(`+${dive.reward.zeichen.pct} % ${SLOT_EFFECT[dive.reward.zeichen.slot]}`) }}) · {{ dive.reward.zeichen.equipped ? $t('angelegt') : $t(`eingeschmolzen zu ${dive.reward.zeichen.scrap} Tiefenmarken`) }}</p>
          <p v-if="dive.ally && dive.reward?.allyMarken" class="hint">{{ $t(`${dive.ally.name} bekommt ${dive.reward.allyMarken} Tiefenmarken für die Hilfe.`) }}</p>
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
.rift { position: relative; height: 54px; margin: 4px 0 8px; border-radius: 14px; overflow: hidden; background: radial-gradient(ellipse at 50% 120%, rgba(90,200,255,0.35), rgba(120,70,255,0.18) 45%, rgba(4,6,20,0.9) 75%); border: 1px solid rgba(90,200,255,0.25); }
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
</style>
