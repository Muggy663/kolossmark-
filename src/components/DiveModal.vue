<script setup lang="ts">
// Tauchgänge: der Wal taucht in einen Riss und kämpft sich mit seinen Begleitern durch mehrere Akte.
import { computed, ref, watch } from 'vue'
import { Waves, X, Shield, HeartPulse, Swords, Eye, Sparkles, Bot, LogOut, Trophy } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt } from '../format'
import { BERUFUNGEN, type BerufungKey } from '../shared/berufung'
import {
  DIVES, CARDS, ABILITY, MECH_NAME, ROLE_NAME, BERUFUNG_ROLE, DIVE_MAX_PER_DAY, autopilot, buildPruefungParty, powerMult, usedBefore, type DiveDef,
  type DiveState, type Role, type Slot,
} from '../shared/dungeon'
import type { PlayerState } from '../shared/economy'
const props = defineProps<{ live: PlayerState; dive?: DiveState | null; berufung?: BerufungKey | null; diveDay?: { day: string; n: number } | null; marken?: number; diveDone?: Record<string, number> | null; now: number; myId: string; myName: string; today: string }>()
const emit = defineEmits<{ close: [] }>()
const ICON: Record<Role, typeof Shield> = { waechter: Shield, heiler: HeartPulse, schaden: Swords, seher: Eye }
const busy = ref(false)
const error = ref('')
const def = computed(() => DIVES[props.dive?.id ?? 'pruefung'])
const running = computed(() => !!props.dive && props.dive.over == null && props.dive.until > props.now)
const finished = computed(() => !!props.dive && !running.value)
const left = computed(() => Math.max(0, DIVE_MAX_PER_DAY - (props.diveDay?.day === props.today ? props.diveDay.n : 0)))
// Im Tauchgang zählt die Rolle, mit der man eingetaucht ist (auch wenn die Berufung inzwischen anders ist)
const myRole = computed<Role | null>(() => (props.dive && props.dive.over == null ? props.dive.slots.find((s) => s.id === props.myId)?.role : null) ?? (props.berufung ? BERUFUNG_ROLE[props.berufung] : null))
const herz = computed(() => props.live.buildings.nervenzentrum)
// Vorschau der Gruppe vor dem Eintauchen
const preview = computed<Slot[]>(() => props.berufung ? buildPruefungParty({ uid: props.myId, name: props.myName, berufung: props.berufung, ships: props.live.ships, herz: herz.value }) : [])
const slots = computed<Slot[]>(() => running.value ? props.dive!.slots : finished.value ? props.dive!.slots : preview.value)
const actIdx = computed(() => props.dive?.act ?? 0)
const act = computed(() => def.value.acts[Math.min(actIdx.value, def.value.acts.length - 1)])
const rec = computed(() => (myRole.value ? autopilot(myRole.value, act.value, actIdx.value) : null))
const card = ref('')
const ability = ref(false)
watch([() => props.dive?.act, running], () => { card.value = rec.value?.card ?? ''; ability.value = false }, { immediate: true })
const abilityUsed = computed(() => !!myRole.value && !!props.dive && usedBefore(def.value, actIdx.value, props.dive.used).includes(myRole.value))
// Auswahl: welche Stufen offen sind und welche zur eigenen Flotte passt
const list = Object.values(DIVES)
const pm = computed(() => powerMult(props.live.ships, herz.value))
const recommended = computed(() => { const want = pm.value >= 1.7 ? 3 : pm.value >= 1.3 ? 2 : 1; return [...list].reverse().find((d) => d.tier <= want && lockReason(d) === null)?.id ?? 'pruefung' })
function lockReason(d: DiveDef): string | null {
  if (herz.value < d.minHerz) return `Ab Kolossherz ${d.minHerz}`
  if (d.needs && !props.diveDone?.[d.needs]) return `Erst „${DIVES[d.needs].name}“ bestehen`
  return null
}
const recTier = computed(() => DIVES[recommended.value].tier)
const hintFor = (d: DiveDef) => lockReason(d) ?? (d.id === recommended.value ? 'Passt zu deiner Flotte' : d.tier < recTier.value ? 'Eher leicht für dich' : 'Sehr schwer für dich')
const TIER_NAME = { 1: 'Normal', 2: 'Heldenhaft', 3: 'Mythisch' } as const
const mins = computed(() => Math.max(0, Math.ceil(((props.dive?.until ?? 0) - props.now) / 60000)))
const last = computed(() => props.dive?.acts.at(-1) ?? null)
const maxDmg = (a: NonNullable<typeof last.value>) => Math.max(1, ...a.stats.map((s) => Math.max(s.dmg, s.heal)))
const nameOf = (id: string, a: DiveState['slots']) => a.find((s) => s.id === id)?.name ?? id
const roleOf = (id: string, a: DiveState['slots']) => a.find((s) => s.id === id)?.role ?? 'schaden'
const pct = (s: Slot) => Math.max(0, Math.min(100, Math.round((s.hull / s.maxHull) * 100)))
const cardName = (r: Role, key: string) => CARDS[r].find((c) => c.key === key)?.name ?? key
async function start(id = 'pruefung') {
  busy.value = true; error.value = ''
  try { await api.startDive({ id }) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function go(auto: boolean) {
  busy.value = true; error.value = ''
  try {
    const n0 = props.dive?.acts.length ?? 0
    const r = (await api.diveAct(auto ? { auto: true, act: actIdx.value } : { act: actIdx.value, orders: { card: card.value, ability: ability.value } })).data
    // Erst weiter, wenn der neue Stand da ist, damit kein zweiter Klick den alten Akt erneut sendet
    for (let i = 0; i < 30 && (props.dive?.acts.length ?? 0) <= n0; i++) await new Promise((res) => setTimeout(res, 100))
    if (r.over === 'won') toast('🌊 Prüfung bestanden', 'Dein Wal taucht wieder auf.', 'epic', 4500)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function leave() {
  busy.value = true; error.value = ''
  try { await api.leaveDive() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const overText = computed(() => ({ won: 'Geschafft! Die Prüfung ist bestanden.', lost: 'Die Gruppe ist gefallen. Das kostet keine Schiffe. Ein Versuch zählt aber für das Tageslimit.', left: 'Du bist früher aufgetaucht.', timeout: 'Die Zeit im Riss ist abgelaufen. Dein Wal ist wieder aufgetaucht.' } as Record<string, string>)[props.dive?.over ?? 'timeout'] ?? '')
</script>
<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal dive">
      <button class="x" title="Schließen" @click="emit('close')"><X :size="18" /></button>
      <h2><Waves :size="20" /> Tauchgänge <small class="beta">Test</small></h2>
      <div class="rift" :class="{ deep: running }" aria-hidden="true"><i /><i /><i /></div>
      <p v-if="!berufung" class="empty">Wähle zuerst im Genom-Tab eine Berufung für deinen Wal. Sie bestimmt deine Rolle im Riss.</p>
      <template v-else>
        <header class="sub">
          <b>{{ def.name }}</b>
          <span v-if="running" class="chip live">Im Riss · noch {{ mins }} Min.</span>
          <span v-else class="chip">Heute noch {{ left }} von {{ DIVE_MAX_PER_DAY }}</span>
          <span v-if="marken" class="chip">Tiefenmarken {{ fmt(marken) }}</span>
        </header>
        <p class="lore">{{ def.lore }}</p>

        <section class="party">
          <div v-for="s in slots" :key="s.id" :class="['pc', s.role, { me: s.id === myId, down: !s.alive }]">
            <span class="ic"><component :is="ICON[s.role]" :size="18" /></span>
            <b>{{ s.id === myId ? s.name + ' (du)' : s.name }}</b>
            <em>{{ ROLE_NAME[s.role] }}</em>
            <div class="bar"><i :style="{ width: (running || finished ? pct(s) : 100) + '%' }" /></div>
          </div>
        </section>

        <!-- Vor dem Eintauchen -->
        <section v-if="!running && !finished" class="start">
          <p>Dein Wal taucht mit den Kommandanten Saia, Brak, Kira und Tamsin ein. Du spielst als <b>{{ myRole ? ROLE_NAME[myRole] : '' }}</b> ({{ berufung ? BERUFUNGEN[berufung].name : '' }}). Je schwerer die Stufe, desto mehr Akte und desto länger der Lauf. Du verlierst keine Schiffe, und dein Wal ist im Riss unsichtbar.</p>
          <ul class="tiers">
            <li v-for="d in list" :key="d.id" :class="['tier', 't' + d.tier, { pick: d.id === recommended, lock: !!lockReason(d) }]">
              <span class="tn">{{ TIER_NAME[d.tier] }}</span>
              <span class="ti"><b>{{ d.name }}</b><small>{{ d.acts.length }} Akte · {{ hintFor(d) }}</small></span>
              <button class="go" :disabled="busy || left <= 0 || !!lockReason(d)" @click="start(d.id)"><Waves :size="15" /> Eintauchen</button>
            </li>
          </ul>
          <p v-if="left <= 0" class="hint">Für heute sind die Tauchgänge aufgebraucht.</p>
        </section>

        <!-- Letzter Akt -->
        <section v-if="last && dive" class="res">
          <h3>{{ last.actName }} · <span :class="last.won ? 'win' : 'lose'">{{ last.won ? 'Sieg' : 'Niederlage' }}</span> nach {{ last.rounds }} Runden</h3>
          <ol class="log"><li v-for="(l, i) in last.log" :key="i" :style="{ '--i': i }">{{ l }}</li></ol>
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
          <h3>Akt {{ actIdx + 1 }} von {{ def.acts.length }}: {{ act.name }}</h3>
          <p class="lore">{{ act.lore }}</p>
          <ul v-if="act.mech.length" class="mech"><li v-for="m in act.mech" :key="m">⚠ {{ MECH_NAME[m] }}</li></ul>
          <div class="cards">
            <button v-for="c in CARDS[myRole]" :key="c.key" :class="['card', { on: card === c.key }]" :disabled="busy" @click="card = c.key">
              <b>{{ c.name }}</b><small>{{ c.desc }}</small>
              <span v-if="rec && rec.card === c.key" class="rec">Empfohlen</span>
            </button>
          </div>
          <label :class="['abil', { off: abilityUsed }]"><input v-model="ability" type="checkbox" :disabled="busy || abilityUsed"> <Sparkles :size="14" /> <b>{{ ABILITY[myRole].name }}</b> <small>{{ abilityUsed ? '(schon benutzt)' : ABILITY[myRole].desc }}</small></label>
          <div class="acts">
            <button class="go" :disabled="busy || !card" @click="go(false)">Los</button>
            <button class="ghost" :disabled="busy" title="Der Autopilot spielt diesen Akt für dich" @click="go(true)"><Bot :size="15" /> Autopilot</button>
            <button class="ghost out" :disabled="busy" @click="leave"><LogOut :size="15" /> Auftauchen</button>
          </div>
        </section>

        <!-- Ende -->
        <section v-if="finished && dive" class="end">
          <p :class="['verdict', dive.over]">{{ overText }}</p>
          <p v-if="dive.reward" class="reward"><Trophy :size="15" /> +{{ dive.reward.marken }} Tiefenmarken<template v-if="dive.reward.chronit"> · +{{ dive.reward.chronit }} Chronit</template><template v-if="dive.reward.titel"> · Titel „{{ dive.reward.titel }}“ freigeschaltet</template></p>
          <button class="go" :disabled="busy || left <= 0" @click="start(dive.id)"><Waves :size="17" /> {{ dive.over === 'won' ? 'Noch einmal' : 'Nochmal versuchen' }}</button>
          <p v-if="left <= 0" class="hint">Für heute sind die Tauchgänge aufgebraucht.</p>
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
@media (max-width: 600px) {
  .modal { padding: 14px 12px; } .party { gap: 5px; } .tier { grid-template-columns: 1fr auto; } .tn { grid-column: 1 / -1; text-align: left; padding: 3px 8px; } .cards { grid-template-columns: 1fr; } .st { grid-template-columns: 84px 1fr auto; }
  .pc b { font-size: 11px; }
}
</style>
