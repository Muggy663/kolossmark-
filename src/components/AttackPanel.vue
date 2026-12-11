<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { SHIP_KEYS, UNITS, fleetCargo, type Ships } from '../shared/units'
import { planFlight, wildDefense } from '../shared/missions'
import type { Colossus } from '../shared/world'
import type { PlayerState } from '../shared/economy'
import { speedMult } from '../shared/genome'
import { BOSS_ID, bossHealth, bossReward, isBossAlive, type BossState } from '../shared/boss'
import { api, errMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'

const props = defineProps<{
  target: Colossus; home: Colossus; live: PlayerState; now: number
  boss?: BossState | null; myHerdId?: string | null; myId?: string
}>()
const emit = defineEmits<{ launched: [] }>()

const pick = reactive<Ships>({ jaeger: 0, frachter: 0, lanze: 0 })
const busy = ref(false)
const error = ref('')
const info = ref('')

const isBoss = computed(() => props.target.id === BOSS_ID)
const isWild = computed(() => !props.target.owner && !isBoss.value)
const isProtected = computed(() => (props.target.protectedUntil ?? 0) > props.now)
const total = computed(() => SHIP_KEYS.reduce((s, k) => s + (pick[k] || 0), 0))
const plan = computed(() => total.value ? planFlight(props.home, props.target, pick, props.now, speedMult(props.live.genes)) : null)
const intel = computed(() => isWild.value ? wildDefense(props.target) : isBoss.value && props.boss ? props.boss.defense : null)

const bossAlive = computed(() => !!props.boss && isBossAlive(props.boss))
const hp = computed(() => props.boss ? bossHealth(props.boss) : 1)
const topDamage = computed(() => {
  const b = props.boss
  if (!b) return []
  const total = Object.values(b.damage).reduce((a, c) => a + c, 0) || 1
  return Object.entries(b.damage).sort((a, c) => c[1] - a[1]).slice(0, 5)
    .map(([uid, d]) => ({ uid, name: b.names[uid] ?? '?', pct: (d / total) * 100 }))
})
const canAttack = computed(() => !isBoss.value || (!!props.myHerdId && bossAlive.value))

function all() { for (const k of SHIP_KEYS) pick[k] = props.live.ships[k] }

async function launch() {
  error.value = ''; info.value = ''; busy.value = true
  try {
    const ships: Record<string, number> = {}
    for (const k of SHIP_KEYS) ships[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
    await api.launchFleet({ target: props.target.id, ships })
    info.value = isBoss.value ? 'Die Flotte stürzt sich auf den Urkoloss!' : 'Flotte gestartet!'
    for (const k of SHIP_KEYS) pick[k] = 0
    emit('launched')
  } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="attack">
    <!-- Urkoloss -->
    <div v-if="isBoss" class="boss">
      <p class="lore">Ein uralter Gigant. Seine Panzer wachsen nicht nach – jede Herde, die ihn angreift, bringt ihn dem Fall näher.
        Wer ihn erlegt, teilt die Beute nach Schadensanteil.</p>
      <template v-if="boss && bossAlive">
        <div class="hpbar"><div class="hp" :style="{ width: hp * 100 + '%' }" /><span>{{ (hp * 100).toFixed(1) }} %</span></div>
        <p class="gen">Generation {{ boss.generation + 1 }} · Beute: {{ fmt(bossReward(boss.generation).erz) }} Erz,
          {{ fmt(bossReward(boss.generation).kristall) }} Kristall, {{ fmt(bossReward(boss.generation).plasma) }} Plasma</p>
        <ol v-if="topDamage.length" class="top">
          <li v-for="t in topDamage" :key="t.uid" :class="{ me: t.uid === myId }">{{ t.name }} <span>{{ t.pct.toFixed(1) }} %</span></li>
        </ol>
      </template>
      <p v-else-if="boss" class="rest">💤 Der Urkoloss ruht<template v-if="boss.respawnAt"> bis {{ fmtClock(boss.respawnAt) }}</template>.
        <template v-if="boss.lastKiller"> Zuletzt erlegt von {{ boss.lastKiller }}.</template></p>
      <p v-if="!myHerdId" class="need">🐋 Nur Mitglieder einer Herde können den Urkoloss angreifen.</p>
    </div>

    <p v-if="intel" class="intel">
      Späherbericht: {{ Object.entries(intel).filter(([, n]) => n).map(([k, n]) => `${fmt(n as number)}× ${UNITS[k as keyof typeof UNITS].name}`).join(', ') || 'keine Abwehr' }}
    </p>
    <p v-if="isProtected" class="prot">🛡 Neulingsschutz bis {{ fmtClock(target.protectedUntil!) }}</p>
    <template v-else-if="canAttack">
      <div v-for="k in SHIP_KEYS" :key="k" class="row">
        <label>{{ UNITS[k].name }}</label>
        <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" />
        <span class="avail">/ {{ live.ships[k] }}</span>
      </div>
      <button class="mini" @click="all">Alle Schiffe</button>
      <p v-if="plan" class="eta">
        Flugzeit {{ fmtDur(plan.arriveAt - now) }} · Ankunft {{ fmtClock(plan.arriveAt) }}<br />
        Laderaum {{ fmt(fleetCargo(pick)) }}
      </p>
      <p v-else-if="total" class="miss">Ziel ist mit diesem Tempo nicht innerhalb von 48 h erreichbar.</p>
      <button class="go" :disabled="busy || !plan" @click="launch">{{ isBoss ? '🔥 Urkoloss angreifen' : '⚔ Angriff starten' }}</button>
    </template>
    <p v-if="error" class="err">{{ error }}</p>
    <p v-if="info" class="ok">{{ info }}</p>
  </div>
</template>

<style scoped>
.attack { margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; display: grid; gap: 5px; }
.intel { margin: 0; font-size: 12px; color: #ffb38a; }
.prot { margin: 0; color: #7dffb0; }
.row { display: grid; grid-template-columns: 1fr 64px 40px; gap: 6px; align-items: center; font-size: 12px; }
.row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 3px; width: 100%; box-sizing: border-box; }
.avail { opacity: 0.6; }
.mini { font-size: 11px; justify-self: start; }
.eta { margin: 0; font-size: 12px; color: #ffd76a; }
.miss { margin: 0; font-size: 12px; color: #999; }
.go { padding: 6px !important; border-color: #ff5a5a !important; color: #ffb0b0 !important; background: #3a1018 !important; }
.go:disabled { opacity: 0.4; }
.err { margin: 0; color: #ff8a8a; }
.ok { margin: 0; color: #7dffb0; }
.boss { display: grid; gap: 5px; }
.lore { margin: 0; font-size: 12px; opacity: 0.8; font-style: italic; }
.hpbar { position: relative; height: 14px; border-radius: 7px; background: #2a0a0a; border: 1px solid #ff6a3a; overflow: hidden; }
.hp { height: 100%; background: linear-gradient(90deg, #ff3a1a, #ffb36a); box-shadow: 0 0 12px #ff6a3a; transition: width .6s; }
.hpbar span { position: absolute; inset: 0; text-align: center; font-size: 10px; line-height: 14px; font-weight: 700; text-shadow: 0 0 3px #000; }
.gen { margin: 0; font-size: 11px; color: #ffd76a; }
.top { margin: 0; padding-left: 18px; font-size: 12px; }
.top li span { float: right; opacity: 0.7; }
.top li.me { color: #ffd76a; }
.rest { margin: 0; color: #9fb4ff; }
.need { margin: 0; color: #7dffb0; font-size: 12px; }
</style>
