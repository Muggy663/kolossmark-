<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { api, db, errMsg, failMsg } from '../firebase'
import {
  HERD_COST, HERD_MAX_MEMBERS, RESONANCE_PER_ALLY, RESONANCE_MAX_ALLIES, RESONANCE_RANGE,
  alliesInRange, roleOf, type Herd, type HerdRole,
  HERD_PROJECTS, HERD_PROJECT_KEYS, HERD_PROJECT_MAX, herdProjectCost, type HerdProjectKey,
  MOTHER_MAX, motherCost, motherOutput, motherBossMult, motherPending,
} from '../shared/herds'
import { RESOURCE_KEYS } from '../shared/economy'
import { fmtClock, fmtDur } from '../format'
import type { Colossus } from '../shared/world'
import type { PlayerState } from '../shared/economy'
import { fmt } from '../format'
import { useConfirmFx } from '../confirmFx'
import HerdChat from './HerdChat.vue'
import type { HerdRaid } from '../shared/raids'
import { webglOk } from '../webgl'
import { defineAsyncComponent } from 'vue'
const Mothership3D = defineAsyncComponent(() => import('./Mothership3D.vue'))

const props = defineProps<{
  herd: Herd | null; myId: string; myName: string; live: PlayerState
  colossus: Colossus; allies: Colossus[]; now: number; allColossi: Colossus[]
  raids?: HerdRaid[]
}>()
const openRaids = computed(() => (props.raids ?? []).filter((r) => r.arriveAt > props.now).sort((a, b) => a.arriveAt - b.arriveAt))

// ── Empfehlungen: Stärke, aktive Mitglieder, Nähe der Bahnen ──
type HerdStats = { score?: number; active?: number; topHerz?: number }
const stats = (h: Herd) => ((h as Herd & { stats?: HerdStats }).stats ?? {}) as HerdStats
/** Anteil der nächsten 24 h, in denen mindestens ein Mitglied in Resonanzreichweite schwimmt. */
function nearness(h: Herd) {
  const mem = props.allColossi.filter((c) => c.herdId === h.id)
  if (!mem.length) return 0
  let hits = 0
  for (let i = 0; i < 24; i++) if (alliesInRange(props.colossus, mem, props.now + i * 3_600_000).length) hits++
  return hits / 24
}
const ranked = computed(() => {
  const maxScore = Math.max(1, ...list.value.map((h) => stats(h).score ?? 0))
  return list.value.map((h) => {
    const s = stats(h), near = nearness(h)
    const full = h.memberCount >= HERD_MAX_MEMBERS
    const fit = full ? -1 : ((s.score ?? 0) / maxScore) * 0.35 + Math.min(1, (s.active ?? 0) / 5) * 0.35 + near * 0.3
    return { h, s, near, fit }
  }).sort((a, b) => b.fit - a.fit)
})

// ── Einladungen ──
interface Invite { herdId: string; herdName: string; tag: string; fromName: string }
const invites = ref<Invite[]>([])
const unsubInv = onSnapshot(query(collection(db, 'herdInvites'), where('uid', '==', props.myId)),
  (s) => { invites.value = s.docs.map((d) => d.data() as Invite) }, () => {})
onBeforeUnmount(() => unsubInv())
const inviteName = ref('')

const error = ref('')
const info = ref('')
const busy = ref(false)
async function run(fn: () => Promise<unknown>, okText = '') {
  error.value = ''; info.value = ''; busy.value = true
  try { await fn(); info.value = okText } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

// ── Ohne Herde: Liste und Gründung ──
const list = ref<Herd[]>([])
const form = reactive({ name: '', tag: '', description: '', open: true })
const canAfford = computed(() => props.live.res.erz >= HERD_COST.erz && props.live.res.kristall >= HERD_COST.kristall)
let unsubList = () => {}
let unsubReq = () => {}

// ── Mit Herde: Anfragen (nur Anführer/Offiziere) ──
interface Req { uid: string; name: string; at: number }
const requests = ref<Req[]>([])
const myRole = computed<HerdRole>(() => props.herd ? roleOf(props.herd, props.myId) : 'member')
const canManage = computed(() => myRole.value !== 'member')

// Neu abonnieren, wenn sich Herde oder eigener Rang ändern
watch([() => props.herd?.id ?? null, canManage], ([id, manage], old) => {
  const herdChanged = !old || old[0] !== id
  if (herdChanged) unsubList()
  unsubReq(); requests.value = []
  if (!id) {
    if (herdChanged) {
      unsubList = onSnapshot(query(collection(db, 'herds'), orderBy('memberCount', 'desc'), limit(30)),
        (s) => { list.value = s.docs.map((d) => ({ ...(d.data() as Omit<Herd, 'id'>), id: d.id })) },
        (e) => { error.value = e.message })
    }
  } else if (manage) {
    unsubReq = onSnapshot(collection(db, 'herds', id, 'requests'),
      (s) => { requests.value = s.docs.map((d) => d.data() as Req) }, () => { /* Rang verloren */ })
  }
}, { immediate: true })
onBeforeUnmount(() => { unsubList(); unsubReq() })

const nearby = computed(() => alliesInRange(props.colossus, props.allies, props.now))
const bonusPct = computed(() => Math.min(RESONANCE_MAX_ALLIES, nearby.value.length) * RESONANCE_PER_ALLY * 100)
const members = computed(() => {
  const h = props.herd
  if (!h) return []
  const order: Record<HerdRole, number> = { leader: 0, officer: 1, member: 2 }
  return h.members.map((uid) => ({
    uid, name: h.memberNames[uid] ?? '?', role: roleOf(h, uid),
    near: nearby.value.some((c) => c.id === uid),
  })).sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name))
})
const roleLabel: Record<HerdRole, string> = { leader: '👑 Anführer', officer: '★ Offizier', member: 'Mitglied' }
const desc = ref('')
watch(() => props.herd?.description, (d) => { desc.value = d ?? '' }, { immediate: true })

// ── Herdenschatz und Projekte ──
const treasury = computed(() => {
  const tr = { erz: 0, kristall: 0, plasma: 0, ...(props.herd?.treasury ?? {}) }
  const p = motherPending(props.herd?.mothership, props.now)
  for (const k of RESOURCE_KEYS) tr[k] += p[k]
  return tr
})
// Herden-Mutterschiff
const motherLv = computed(() => props.herd?.mothership?.level ?? 0)
const motherNext = computed(() => motherCost(motherLv.value + 1))
const motherAffordable = computed(() => RESOURCE_KEYS.every((r) => treasury.value[r] >= motherNext.value[r]))
const show3d = ref(webglOk())
const donate = reactive({ erz: 0, kristall: 0, plasma: 0 })
const RES_NAME = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' } as const
const lv = (k: HerdProjectKey) => props.herd?.projects?.[k] ?? 0
// Bestätigungseffekt für Projekte und Mutterschiff (Kosten kommen aus dem Herdenschatz)
const { fx, fire, on } = useConfirmFx()
async function buyProject(k: HerdProjectKey) {
  const c = herdProjectCost(k, lv(k)), next = lv(k) + 1
  await run(() => api.buyHerdProject({ project: k }), `${HERD_PROJECTS[k].name} ausgebaut!`)
  if (!error.value) fire('p:' + k, c, `⬆ Stufe ${next}`)
}
async function buyMother() {
  const c = motherNext.value, first = !motherLv.value, next = motherLv.value + 1
  await run(() => api.buildMothership(), first ? 'Das Mutterschiff erwacht!' : 'Mutterschiff ausgebaut!')
  if (!error.value) fire('mother', c, first ? '🛸 erwacht' : `⬆ Stufe ${next}`)
}
const affordable = (k: HerdProjectKey) => {
  const c = herdProjectCost(k, lv(k))
  return RESOURCE_KEYS.every((r) => treasury.value[r] >= c[r])
}
function doDonate() {
  const res = { erz: Math.floor(donate.erz || 0), kristall: Math.floor(donate.kristall || 0), plasma: Math.floor(donate.plasma || 0) }
  void run(() => api.donateToHerd({ res }), 'Danke! Deine Spende liegt im Herdenschatz.').then(() => { if (!error.value) { donate.erz = 0; donate.kristall = 0; donate.plasma = 0 } })
}
const grantTo = ref('')
const grant = reactive({ erz: 0, kristall: 0, plasma: 0 })
function doGrant() {
  const res = { erz: Math.floor(grant.erz || 0), kristall: Math.floor(grant.kristall || 0), plasma: Math.floor(grant.plasma || 0) }
  void run(() => api.grantFromHerd({ to: grantTo.value, res }), 'Ausgezahlt.')
}
</script>

<template>
  <div class="herd">
    <!-- Ohne Herde -->
    <template v-if="!herd">
      <p class="intro">{{ $t(`Herden sind Bündnisse von Kolossen. Schwimmen Verbündete in deiner Nähe (≤ ${RESONANCE_RANGE} Einheiten), steigt deine Produktion um ${RESONANCE_PER_ALLY * 100} % pro Koloss (max. +${RESONANCE_PER_ALLY * RESONANCE_MAX_ALLIES * 100} %). Herdenmitglieder können sich nicht angreifen.`) }}</p>

      <template v-if="invites.length">
        <h4 class="inv">{{ $t('✉ Einladungen') }}</h4>
        <ul class="hlist">
          <li v-for="i in invites" :key="i.herdId" class="invite">
            <div v-html="$tr(`<strong>[${i.tag}] ${i.herdName}</strong> lädt dich ein <small>(von ${i.fromName})</small>`)" />
            <div class="row2">
              <button class="ok" :disabled="busy" @click="run(() => api.answerInvite({ herdId: i.herdId, accept: true }), 'Willkommen in der Herde!')">{{ $t('Annehmen') }}</button>
              <button :disabled="busy" @click="run(() => api.answerInvite({ herdId: i.herdId, accept: false }))">{{ $t('Ablehnen') }}</button>
            </div>
          </li>
        </ul>
      </template>

      <h4>{{ $t('Herden im System') }}</h4>
      <p v-if="!list.length" class="empty">{{ $t('Noch keine Herden. Gründe die erste!') }}</p>
      <ul class="hlist">
        <li v-for="(r, idx) in ranked" :key="r.h.id" :class="{ rec: idx === 0 && r.fit > 0 }">
          <span v-if="idx === 0 && r.fit > 0" class="recbadge">{{ $t('⭐ Empfohlen für dich') }}</span>
          <div class="head"><strong>[{{ r.h.tag }}] {{ r.h.name }}</strong><span>{{ r.h.memberCount }}/{{ HERD_MAX_MEMBERS }}</span></div>
          <div class="metrics">
            <span :title="$t('Ranglistenpunkte')">🏆 {{ fmt(r.s.score ?? 0) }}</span>
            <span :title="$t('In den letzten 3 Tagen aktiv')">🟢 {{ $t(`${r.s.active ?? '–'} aktiv`) }}</span>
            <span :title="$t('Stärkster Koloss (Kolossherz)')">❤ {{ r.s.topHerz ?? '–' }}</span>
            <span :title="$t('Wie oft Mitglieder in den nächsten 24 h in deiner Nähe schwimmen')">📡 {{ $t(`Nähe ${Math.round(r.near * 100)} %`) }}</span>
          </div>
          <p v-if="r.h.description" class="d">{{ r.h.description }}</p>
          <button :disabled="busy || r.h.memberCount >= HERD_MAX_MEMBERS"
            @click="run(() => api.joinHerd({ herdId: r.h.id }), r.h.open ? 'Willkommen in der Herde!' : 'Anfrage gesendet. Ein Anführer muss zustimmen.')">
            {{ r.h.open ? $t('Beitreten') : $t('Anfrage senden') }}
          </button>
        </li>
      </ul>

      <h4>{{ $t('Eigene Herde gründen') }}</h4>
      <form class="create" @submit.prevent="run(() => api.createHerd({ ...form, tag: form.tag.toUpperCase() }), 'Herde gegründet!')">
        <input v-model="form.name" :placeholder="$t('Name (3–24 Zeichen)')" maxlength="24" required />
        <input v-model="form.tag" :placeholder="$t('Kürzel (2–5, z. B. NOVA)')" maxlength="5" required class="tag" />
        <textarea v-model="form.description" :placeholder="$t('Beschreibung (optional)')" maxlength="300" rows="2" />
        <label class="chk"><input v-model="form.open" type="checkbox" /> {{ $t('Offen für alle (sonst nur auf Anfrage)') }}</label>
        <button :disabled="busy || !canAfford">{{ $t(`Gründen (${fmt(HERD_COST.erz)} Erz, ${fmt(HERD_COST.kristall)} Kristall)`) }}</button>
      </form>
    </template>

    <!-- Mit Herde -->
    <template v-else>
      <h3>[{{ herd.tag }}] {{ herd.name }}</h3>
      <p v-if="herd.description" class="d">{{ herd.description }}</p>
      <div :class="['reso', { on: bonusPct > 0 }]">
        <strong>{{ $t(`Schwarmresonanz: +${bonusPct} %`) }}</strong>
        <span>{{ $t(`${nearby.length} Verbündete in Reichweite`) }}</span>
      </div>

      <h4>{{ $t(`Mitglieder (${herd.memberCount}/${HERD_MAX_MEMBERS})`) }}</h4>
      <ul class="mlist">
        <li v-for="m in members" :key="m.uid">
          <span class="dot" :class="{ near: m.near }" :title="m.near ? $t('in Resonanzreichweite') : ''" />
          <span class="mn">{{ m.name }}<template v-if="m.uid === myId"> {{ $t('(du)') }}</template></span>
          <span class="role">{{ $t(roleLabel[m.role]) }}</span>
          <span v-if="m.uid !== myId && myRole === 'leader'" class="acts">
            <button v-if="m.role === 'member'" :title="$t('Zum Offizier ernennen')" @click="run(() => api.setHerdRole({ uid: m.uid, role: 'officer' }))">★</button>
            <button v-if="m.role === 'officer'" :title="$t('Zum Mitglied herabstufen')" @click="run(() => api.setHerdRole({ uid: m.uid, role: 'member' }))">☆</button>
            <button :title="$t('Führung übergeben')" @click="run(() => api.setHerdRole({ uid: m.uid, role: 'leader' }))">👑</button>
          </span>
          <button v-if="m.uid !== myId && canManage && m.role !== 'leader' && !(myRole === 'officer' && m.role === 'officer')"
            class="kick" :title="$t('Aus der Herde werfen')" @click="run(() => api.kickHerdMember({ uid: m.uid }))">✕</button>
        </li>
      </ul>

      <h4>{{ $t('Herdenschatz') }}</h4>
      <div class="treasury">
        <span v-for="r in RESOURCE_KEYS" :key="r"><b>{{ fmt(treasury[r]) }}</b> {{ $t(RES_NAME[r]) }}</span>
      </div>
      <form class="donate" @submit.prevent="doDonate">
        <label v-for="r in RESOURCE_KEYS" :key="r">{{ $t(RES_NAME[r]) }}
          <input v-model.number="donate[r]" type="number" min="0" :max="Math.floor(live.res[r])" inputmode="numeric" />
        </label>
        <button :disabled="busy || donate.erz + donate.kristall + donate.plasma <= 0">{{ $t('Spenden') }}</button>
      </form>

      <h4>{{ $t('🛸 Herden-Mutterschiff') }}</h4>
      <div :class="['mother', { 'fx-on': on('mother') }]">
        <span v-if="on('mother')" :key="fx!.id" class="fx-float">{{ $t(fx!.text) }}</span>
        <Mothership3D v-if="motherLv && show3d" :level="motherLv" @failed="show3d = false" />
        <div v-else-if="motherLv" class="m2d"><span>🛸</span></div>
        <p class="d">{{ motherLv ? $t(`Stufe ${motherLv}/${MOTHER_MAX}`) : $t('Noch nicht gebaut.') }} {{ $t('Das Mutterschiff produziert Rohstoffe direkt in den Herdenschatz und stärkt jeden Angriff eurer Mitglieder auf den Urkoloss.') }}</p>
        <div v-if="motherLv" class="peff">{{ $t(`+${fmt(motherOutput(motherLv).erz)} Erz · +${fmt(motherOutput(motherLv).kristall)} Kristall · +${fmt(motherOutput(motherLv).plasma)} Plasma pro Stunde · +${Math.round((motherBossMult(motherLv) - 1) * 100)} % Angriff gegen den Urkoloss`) }}</div>
        <template v-if="motherLv < MOTHER_MAX">
          <div class="pcost">
            <span v-for="r in RESOURCE_KEYS" :key="r" :class="{ miss: treasury[r] < motherNext[r] }">{{ fmt(motherNext[r]) }} {{ $t(RES_NAME[r]) }}</span>
          </div>
          <button v-if="canManage" :disabled="busy || !motherAffordable" @click="buyMother">{{ motherLv ? $t(`Auf Stufe ${motherLv + 1} ausbauen`) : $t('Mutterschiff bauen') }}</button>
          <p v-else class="d">{{ $t('Anführer und Offiziere bauen es aus dem Herdenschatz. Spenden helfen!') }}</p>
        </template>
      </div>

      <h4>{{ $t('Herdenprojekte') }}</h4>
      <p class="d">{{ $t('Projekte wirken für alle Mitglieder. Anführer und Offiziere bauen sie mit dem Herdenschatz aus.') }}</p>
      <ul class="plist">
        <li v-for="k in HERD_PROJECT_KEYS" :key="k" :class="{ done: lv(k) >= HERD_PROJECT_MAX, 'fx-on': on('p:' + k) }">
          <span v-if="on('p:' + k)" :key="fx!.id" class="fx-float">{{ $t(fx!.text) }}</span>
          <div class="head"><strong>{{ $t(HERD_PROJECTS[k].name) }}</strong><span class="plv">{{ $t(`Stufe ${lv(k)}/${HERD_PROJECT_MAX}`) }}</span></div>
          <p class="d">{{ $t(HERD_PROJECTS[k].desc) }}</p>
          <div class="peff">{{ $t('Jetzt:') }} {{ lv(k) ? $t(HERD_PROJECTS[k].effect(lv(k))) : $t('noch ohne Wirkung') }}<template v-if="lv(k) < HERD_PROJECT_MAX"> ➜ {{ $t(HERD_PROJECTS[k].effect(lv(k) + 1)) }}</template></div>
          <template v-if="lv(k) < HERD_PROJECT_MAX">
            <div class="pcost">
              <span v-for="r in RESOURCE_KEYS" :key="r" :class="{ miss: treasury[r] < herdProjectCost(k, lv(k))[r] }">{{ fmt(herdProjectCost(k, lv(k))[r]) }} {{ $t(RES_NAME[r]) }}</span>
            </div>
            <button v-if="canManage" :disabled="busy || !affordable(k)" @click="buyProject(k)">{{ $t('Ausbauen') }}</button>
          </template>
        </li>
      </ul>

      <details v-if="myRole === 'leader'" class="settings">
        <summary>{{ $t('Aus dem Schatz auszahlen') }}</summary>
        <select v-model="grantTo">
          <option value="" disabled>{{ $t('Mitglied wählen') }}</option>
          <option v-for="m in members.filter((x) => x.uid !== myId)" :key="m.uid" :value="m.uid">{{ m.name }}</option>
        </select>
        <div class="donate">
          <label v-for="r in RESOURCE_KEYS" :key="r">{{ $t(RES_NAME[r]) }}
            <input v-model.number="grant[r]" type="number" min="0" :max="treasury[r]" inputmode="numeric" />
          </label>
          <button :disabled="busy || !grantTo || grant.erz + grant.kristall + grant.plasma <= 0" @click="doGrant">{{ $t('Auszahlen') }}</button>
        </div>
      </details>

      <template v-if="herd.log?.length">
        <h4>{{ $t('Herdenchronik') }}</h4>
        <ul class="hlog">
          <li v-for="(e, i) in herd.log" :key="i"><span class="time">{{ fmtClock(e.at) }}</span> {{ $t(e.text) }}</li>
        </ul>
      </template>

      <template v-if="canManage && requests.length">
        <h4 class="warn">{{ $t('Aufnahmeanfragen') }}</h4>
        <ul class="mlist">
          <li v-for="r in requests" :key="r.uid">
            <span class="mn">{{ r.name }}</span>
            <button @click="run(() => api.respondHerdRequest({ herdId: herd!.id, uid: r.uid, accept: true }))">{{ $t('Annehmen') }}</button>
            <button @click="run(() => api.respondHerdRequest({ herdId: herd!.id, uid: r.uid, accept: false }))">{{ $t('Ablehnen') }}</button>
          </li>
        </ul>
      </template>

      <form v-if="canManage" class="invform" @submit.prevent="run(() => api.inviteToHerd({ name: inviteName }), 'Einladung verschickt.').then(() => { inviteName = '' })">
        <input v-model="inviteName" :placeholder="$t('Kommandant einladen (Name)')" maxlength="20" />
        <button :disabled="busy || inviteName.length < 3">{{ $t('✉ Einladen') }}</button>
      </form>

      <h4>{{ $t('⚔ Herdenangriffe') }} <small>{{ openRaids.length }}</small></h4>
      <p v-if="!openRaids.length" class="hint">{{ $t('Wer aus der Herde angreift, kündigt das hier automatisch an. Andere tippen dasselbe Ziel an und schließen sich mit einem Haken an – alle Flotten schlagen gemeinsam ein.') }}</p>
      <ul v-else class="raids">
        <li v-for="r in openRaids" :key="r.leaderId" :class="{ mine: r.owner === myId }">
          <b>{{ r.ownerName }}</b> → {{ r.targetName }}<template v-if="r.system === 'vorrh'"> (Vorrh-12)</template>
          <span>{{ $t(`Einschlag ${fmtClock(r.arriveAt)} · noch ${fmtDur(r.arriveAt - now)}`) }}</span>
          <small v-if="r.members.length">{{ $t(`dabei: ${r.members.join(', ')}`) }}</small>
          <small v-else-if="r.owner !== myId">{{ r.system === 'vorrh' ? $t('Ziel in Vorrh-12 antippen → „anschließen“') : $t('Ziel auf der Karte antippen → „anschließen“') }}</small>
        </li>
      </ul>

      <h4>{{ $t('Herdenchat') }}</h4>
      <HerdChat :herd-id="herd.id" :my-id="myId" :my-name="myName" />

      <details v-if="myRole === 'leader'" class="settings">
        <summary>{{ $t('Einstellungen') }}</summary>
        <label class="chk">
          <input type="checkbox" :checked="herd.open" @change="run(() => api.updateHerd({ open: ($event.target as HTMLInputElement).checked }))" />
          {{ $t('Offen für alle') }}
        </label>
        <textarea v-model="desc" maxlength="300" rows="2" :placeholder="$t('Beschreibung')" />
        <button @click="run(() => api.updateHerd({ description: desc }), 'Gespeichert.')">{{ $t('Beschreibung speichern') }}</button>
      </details>

      <button class="leave" :disabled="busy" @click="run(() => api.leaveHerd())">{{ $t('Herde verlassen') }}</button>
    </template>
    <p v-if="info" class="ok">{{ $t(info) }}</p>
  </div>
</template>

<style scoped>
.herd { display: grid; gap: 6px; }
h3 { margin: 0; color: #7dffb0; }
h4 { margin: 8px 0 2px; color: #9fb4ff; }
h4.warn { color: #ffb36a; }
.intro, .d, .empty { font-size: 12px; opacity: 0.75; margin: 0; }
.hlist, .mlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.hlist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; display: grid; gap: 4px; }
.head { display: flex; justify-content: space-between; }
.create { display: grid; gap: 5px; }
.create input, textarea { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 5px; font: inherit; resize: vertical; }
.chk { font-size: 12px; display: flex; gap: 6px; align-items: center; }
.reso { background: rgba(125,255,176,0.06); border: 1px solid rgba(125,255,176,0.25); border-radius: 6px; padding: 6px 8px; display: grid; }
.reso.on { background: rgba(125,255,176,0.15); border-color: #7dffb0; box-shadow: 0 0 12px rgba(125,255,176,0.25); }
.reso span { font-size: 12px; opacity: 0.8; }
.mlist li { display: flex; align-items: center; gap: 6px; background: rgba(30,40,80,0.35); border-radius: 5px; padding: 4px 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #3a4a8a; flex: 0 0 auto; }
.dot.near { background: #7dffb0; box-shadow: 0 0 6px #7dffb0; }
.mn { flex: 1; }
.role { font-size: 11px; opacity: 0.7; }
.acts { display: flex; gap: 2px; }
.acts button, .kick { padding: 1px 5px !important; font-size: 11px; }
.kick { color: #ff8a8a !important; }
.settings { font-size: 12px; display: grid; gap: 5px; }
.settings summary { cursor: pointer; color: #9fb4ff; }
.settings textarea { width: 100%; box-sizing: border-box; }
.leave { margin-top: 6px; color: #ff8a8a !important; }
.err { color: #ff8a8a; margin: 0; }
.hlist li { position: relative; }
.hlist li.rec { border: 1px solid rgba(255,215,106,0.6); box-shadow: 0 0 18px rgba(255,215,106,0.18); background: linear-gradient(135deg, rgba(80,60,10,0.35), rgba(30,40,80,0.45)); }
.recbadge { font-size: 10px; color: #ffd76a; letter-spacing: 0.5px; font-weight: 700; }
.metrics { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; color: var(--muted); }
h4.inv { color: #9fe8ff; }
.invite { border: 1px solid rgba(127,227,255,0.5); }
.row2 { display: flex; gap: 6px; } .row2 button { flex: 1; } .row2 .ok { border-color: #7dffb0; color: #7dffb0; }
.invform { display: flex; gap: 5px; } .invform input { flex: 1; min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 5px; }
.ok { color: #7dffb0; margin: 0; }
.mother { display: grid; gap: 6px; padding: 8px; border-radius: 14px; border: 1px solid rgba(169,155,255,0.35); background: linear-gradient(160deg, rgba(60,40,140,0.35), rgba(10,14,34,0.55)); }
.mother button { border-radius: 10px; padding: 7px; font-weight: 700; }
.m2d { height: 90px; display: grid; place-items: center; font-size: 46px; border-radius: 12px; background: radial-gradient(circle, rgba(110,70,220,0.4), transparent 70%); animation: mfloat 3s ease-in-out infinite; }
@keyframes mfloat { 50% { transform: translateY(-6px); } }
.treasury { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; background: rgba(255,215,106,0.07); border: 1px solid rgba(255,215,106,0.25); border-radius: 10px; padding: 6px 8px; }
.treasury b { color: var(--gold, #ffd76a); }
.donate { display: grid; grid-template-columns: repeat(3, 1fr) auto; gap: 5px; align-items: end; }
.donate label { display: grid; gap: 2px; font-size: 11px; color: var(--muted); }
.donate input, .settings select { min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 5px; font: inherit; }
.plist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.plist li { background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line, rgba(255,255,255,0.08)); border-radius: 12px; padding: 8px; display: grid; gap: 4px; }
.plist li.done { border-color: rgba(125,255,176,0.5); }
.plv { font-size: 11px; color: var(--muted); }
.peff { font-size: 12px; color: #9fe8ff; }
.pcost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; opacity: 0.85; }
.pcost .miss { color: #ff8a8a; }
.hlog { list-style: none; padding: 0; margin: 0; display: grid; gap: 2px; font-size: 11.5px; opacity: 0.85; max-height: 160px; overflow-y: auto; }
.hlog .time { opacity: 0.55; margin-right: 4px; }
@media (max-width: 420px) { .donate { grid-template-columns: repeat(3, 1fr); } .donate button { grid-column: 1 / -1; } }
.raids { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
.raids li { display: grid; gap: 2px; padding: 7px 9px; border-radius: 10px; font-size: 12px; border: 1px solid rgba(255,179,106,0.35); background: rgba(80,40,10,0.2); }
.raids li.mine { border-color: rgba(255,215,106,0.55); }
.raids span, .raids small { color: var(--muted); font-size: 11px; }
</style>
