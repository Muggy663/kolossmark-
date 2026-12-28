<script setup lang="ts">
import { intlLocale, t } from '../i18n'
import { shareOrCopy } from '../invite'
import { toast } from '../toast'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import { Trophy, X, Hammer, Dna, Rocket, Skull, Bot, ArrowUp, ArrowDown, LocateFixed } from 'lucide-vue-next'
import { rollSnapshot, rankDelta, topMovers, type RankSnap } from '../shared/r3herd'
import { weekId } from '../shared/sternenruf'
import { db } from '../firebase'
import { WORLD_ID } from '../shared/world'
import type { Rankings } from '../shared/ranking'
import { fmt } from '../format'
import { withRivals, nextRival, isRival } from '../shared/rivals'
import { useEscClose } from '../escClose'
import P6Banner from './P6Banner.vue'
import type { TeamRank } from '../shared/p6herd'

const props = defineProps<{ myId: string; myHerdId: string | null; demo?: Rankings }>()
const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))

const tab = ref<'players' | 'herds' | 'team' | 'tower' | 'fame'>('players')
// p6: Teamrang (Wochenziel, Herdenhilfe, Sammelangriffe, Spenden, Bauwerk). Wird erst beim Öffnen des Reiters einmal gelesen.
const team = ref<TeamRank | null>(null)
const teamLoaded = ref(false)
watch(tab, async (v) => {
  if (v !== 'team' || teamLoaded.value) return
  teamLoaded.value = true
  if (props.demo) return
  try { const s = await getDoc(doc(db, 'world', WORLD_ID, 'meta', 'teamRank')); team.value = s.exists() ? (s.data() as TeamRank) : null } catch { teamLoaded.value = false }
})
const teamRows = computed(() => (team.value?.herds ?? []).map((h, i) => ({ h, i })).filter((r) => hit(r.h.name, r.h.tag)))
const myTeamRank = computed(() => props.myHerdId ? (team.value?.herds ?? []).findIndex((h) => h.id === props.myHerdId) + 1 : 0)
// Ruhmeshalle: Erstleistungen
const fame = ref<{ text: string; at: number }[]>([])
const unsubFame = props.demo ? () => {} : onSnapshot(doc(db, 'world', WORLD_ID, 'meta', 'fame'), (s) => { fame.value = Object.values((s.data()?.firsts ?? {}) as Record<string, { text: string; at: number }>).sort((a, b) => a.at - b.at) })
onBeforeUnmount(() => unsubFame())
const day = (t: number) => new Date(t).toLocaleDateString(intlLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' })
/** Rekorde aus der Rangliste. */
const best = (key: 'raids' | 'army' | 'genes' | 'build') => data.value?.players.slice().sort((a, b) => b[key] - a[key])[0] ?? null
const data = ref<Rankings | null>(props.demo ?? null)
const unsub = props.demo ? () => {} : onSnapshot(doc(db, 'world', WORLD_ID, 'meta', 'rankings'), (s) => { data.value = s.exists() ? (s.data() as Rankings) : null })
onBeforeUnmount(() => unsub())

const time = (t: number) => new Date(t).toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' })
const towerList = () => (data.value?.players ?? []).filter((p) => (p.tower ?? 0) > 0).sort((a, b) => (b.tower ?? 0) - (a.tower ?? 0))
// Rivalen (KI) mischen sich nur in die Spielerliste, Rekorde und Turm bleiben echt
const showRivals = ref(localStorage.getItem('km-rivals') !== '0')
function toggleRivals() { showRivals.value = !showRivals.value; localStorage.setItem('km-rivals', showRivals.value ? '1' : '0') }
const players = computed(() => !data.value ? [] : showRivals.value && !props.demo ? withRivals(data.value.players, Date.now()) : data.value.players)
const myScore = computed(() => data.value?.players.find((p) => p.uid === props.myId)?.score ?? null)
const chase = computed(() => showRivals.value && !props.demo && myScore.value !== null ? nextRival(myScore.value, Date.now()) : null)
const myRank = () => players.value.findIndex((p) => p.uid === props.myId) + 1
// Filter: alle Spieler oder nur die eigene Herde (Rang bleibt der globale Rang)
const scope = ref<'all' | 'herd'>('all')
const myHerdTag = computed(() => data.value?.herds.find((h) => h.id === props.myHerdId)?.tag ?? data.value?.players.find((p) => p.uid === props.myId)?.herdTag ?? null)
// Wochen-Aufsteiger: Vergleich mit dem Stand der Vorwoche, gemerkt nur auf diesem Gerät (erster Besuch je Woche)
const SNAP_KEY = 'km-rank-snap'
const snap = ref<RankSnap | null>(null)
const realRanks = computed(() => {
  const m: Record<string, number> = {}
  ;(data.value?.players ?? []).slice().sort((a, b) => b.score - a.score).slice(0, 200).forEach((p, i) => { m[p.uid] = i + 1 })
  return m
})
watch(data, (d) => {
  if (!d || snap.value || props.demo) return
  let stored: RankSnap | null = null
  try { stored = JSON.parse(localStorage.getItem(SNAP_KEY) ?? 'null') as RankSnap | null } catch { stored = null }
  if (stored && (typeof stored.week !== 'string' || typeof stored.ranks !== 'object' || typeof stored.base !== 'object')) stored = null
  const s = rollSnapshot(stored, weekId(Date.now()), realRanks.value)
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(s)) } catch { /* privat */ }
  snap.value = s
}, { immediate: true })
/** Rangänderung seit der Vorwoche (positiv = aufgestiegen). */
const moved = (uid: string) => snap.value && realRanks.value[uid] ? rankDelta(snap.value.base, uid, realRanks.value[uid]) : null
const movers = computed(() => !snap.value ? [] : topMovers(snap.value.base, Object.entries(realRanks.value).map(([uid, rank]) => ({ uid, rank })), 3)
  .map((m) => ({ ...m, name: data.value?.players.find((p) => p.uid === m.uid)?.name ?? '?' })))
const agoText = computed(() => {
  const min = Math.max(0, Math.round((Date.now() - (data.value?.updatedAt ?? 0)) / 60_000))
  return min < 1 ? t('gerade eben') : t(`vor ${min} min`)
})
// Herdenwertung: Uralten-Stufen (bossTier) zählen wie in der Punkteformel, ältere Herden nutzen die Erlegungen
const herdSort = ref<'score' | 'boss'>('score')
const bossOf = (h: { bossKills: number; bossTier?: number }) => Math.max(h.bossKills, h.bossTier ?? 0)
const herdRows = computed(() => (data.value?.herds ?? []).slice().sort((a, b) => herdSort.value === 'boss' ? bossOf(b) - bossOf(a) || b.score - a.score : b.score - a.score))
const myHerdRank = computed(() => props.myHerdId ? herdRows.value.findIndex((h) => h.id === props.myHerdId) + 1 : 0)
const myTowerRank = computed(() => towerList().findIndex((p) => p.uid === props.myId) + 1)
// Suche und „Mein Platz“: Rang bleibt der echte Rang, auch wenn gefiltert wird
const q = ref('')
const qn = computed(() => q.value.trim().toLowerCase())
const hit = (...v: (string | null | undefined)[]) => !qn.value || v.some((x) => (x ?? '').toLowerCase().includes(qn.value))
const playerRows = computed(() => players.value.map((p, i) => ({ p, i })).filter((r) => (qn.value || scope.value === 'herd' || players.value.length < 3 || r.i >= 3)
  && (scope.value === 'all' || (!!myHerdTag.value && r.p.herdTag === myHerdTag.value)) && hit(r.p.name, r.p.colossus, r.p.herdTag)))
const herdShown = computed(() => herdRows.value.map((h, i) => ({ h, i })).filter((r) => hit(r.h.name, r.h.tag)))
const towerShown = computed(() => towerList().map((p, i) => ({ p, i })).filter((r) => hit(r.p.name, r.p.herdTag)))
const hasMine = computed(() => tab.value === 'players' ? myRank() > 0 : tab.value === 'herds' ? myHerdRank.value > 0 : tab.value === 'tower' ? myTowerRank.value > 0 : false)
// Pfeiltasten wechseln den Reiter (Tastatur und Hardware-Tastatur am Tablet)
const TABS = ['players', 'herds', 'team', 'tower', 'fame'] as const
function onTabKey(e: KeyboardEvent) {
  const i = TABS.indexOf(tab.value)
  const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1
  if (n < 0) return
  e.preventDefault()
  tab.value = TABS[(n + TABS.length) % TABS.length]
  void nextTick(() => (document.querySelector('.rank .tabs [aria-selected=true]') as HTMLElement | null)?.focus())
}
async function shareRank() {
  const text = t('Ich bin in Kolossmark auf Platz {0} von {1}. Schaffst du das auch?').replace('{0}', () => String(myRank())).replace('{1}', () => String(players.value.length))
  const r = await shareOrCopy('Kolossmark', text, 'https://kolossmark.de/')
  if (r === 'copied') toast('Text und Link kopiert', 'Jetzt in einen Chat einfügen.', 'success', 3000)
  else if (r === 'failed') toast('Kopieren nicht möglich', 'Dein Browser erlaubt den Zugriff auf die Zwischenablage nicht.', 'warn', 4000)
}
function jumpMine() {
  q.value = ''
  void nextTick(() => document.querySelector('.rank li.me, .rank tr.me, .rank .pod.me')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal rank" role="dialog" aria-modal="true" :aria-label="$t('Ranglisten')">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><Trophy :size="19" /> {{ $t('Ranglisten · Seraph-7') }}</h2>
      <nav class="tabs" role="tablist" :aria-label="$t('Ranglisten')" @keydown="onTabKey">
        <button role="tab" :aria-selected="tab === 'players'" :class="{ on: tab === 'players' }" @click="tab = 'players'">{{ $t('Spieler') }}</button>
        <button role="tab" :aria-selected="tab === 'herds'" :class="{ on: tab === 'herds' }" @click="tab = 'herds'">{{ $t('Herden') }}</button>
        <button role="tab" :aria-selected="tab === 'team'" :class="{ on: tab === 'team' }" data-tab="team" @click="tab = 'team'">{{ $t('Teamarbeit') }}</button>
        <button role="tab" :aria-selected="tab === 'tower'" :class="{ on: tab === 'tower' }" data-tab="tower" @click="tab = 'tower'">{{ $t('Leerenturm') }}</button>
        <button role="tab" :aria-selected="tab === 'fame'" :class="{ on: tab === 'fame' }" @click="tab = 'fame'">{{ $t('Ruhmeshalle') }}</button>
      </nav>
      <section v-if="tab === 'fame'" class="fame">
        <h3>{{ $t('Rekorde') }}</h3>
        <ul v-if="data" class="recs">
          <li v-if="best('raids')"><span>{{ $t('Meiste Raubzüge') }}</span><b>{{ best('raids')!.name }}</b><em>{{ fmt(best('raids')!.raids) }}</em></li>
          <li v-if="best('army')"><span>{{ $t('Größte Armee') }}</span><b>{{ best('army')!.name }}</b><em>{{ fmt(best('army')!.army) }}</em></li>
          <li v-if="best('genes')"><span>{{ $t('Weitestes Genom') }}</span><b>{{ best('genes')!.name }}</b><em>{{ fmt(best('genes')!.genes) }}</em></li>
          <li v-if="best('build')"><span>{{ $t('Größte Stadt') }}</span><b>{{ best('build')!.name }}</b><em>{{ fmt(best('build')!.build) }}</em></li>
        </ul>
        <h3>{{ $t('Erstleistungen') }}</h3>
        <p v-if="!fame.length" class="empty">{{ $t('Noch keine Einträge. Wer ist der Erste?') }}</p>
        <ul v-else class="firsts"><li v-for="f in fame" :key="f.at + f.text"><span>{{ day(f.at) }}</span> {{ $t(f.text) }}</li></ul>
      </section>
      <section v-else-if="tab === 'team'" class="teamr">
        <p class="meta">{{ $t('Teamarbeit zählt: Wochenziel (5 je Punkt), Herdenhilfe, Sammelangriffe (10 je Teilnahme), Spenden und die Stufe des Herdenbauwerks. Einsteiger-Herden zählen nicht mit.') }}</p>
        <p v-if="!team" class="empty">{{ $t('Der Teamrang wird bei der nächsten Berechnung angelegt (alle 15 Minuten).') }}</p>
        <template v-else>
          <span v-if="myTeamRank" class="mine" v-html="$tr(`Deine Herde: Platz <b>${myTeamRank}</b> von ${team.herds.length}`)" />
          <table>
            <thead><tr><th class="no">#</th><th>{{ $t('Herde') }}</th><th class="num" :title="$t('Punkte im Wochenziel dieser Woche')">{{ $t('Ziel') }}</th><th class="num" :title="$t('Herdenhilfe')">{{ $t('Hilfe') }}</th><th class="num" :title="$t('Sammelangriffe')">{{ $t('Angriffe') }}</th><th class="num" :title="$t('Herdenbauwerk')">{{ $t('Bauwerk') }}</th><th class="num">{{ $t('Punkte') }}</th></tr></thead>
            <tbody>
              <tr v-for="{ h, i } in teamRows" :key="h.id" :class="{ me: h.id === myHerdId, top: i < 3 }">
                <td class="no"><span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span></td>
                <td class="who"><P6Banner v-if="h.banner" :banner="h.banner" size="xs" /> <span class="tag">[{{ h.tag }}]</span> {{ h.name }}<small>{{ $t(` Mitglieder`) }}</small></td>
                <td class="num">{{ h.goal }}</td><td class="num">{{ fmt(h.helps) }}</td><td class="num">{{ fmt(h.rallies) }}</td><td class="num">{{ h.monument }}/10</td><td class="num sc">{{ fmt(h.pts) }}</td>
              </tr>
            </tbody>
          </table>
        </template>
      </section>
      <p v-else-if="!data" class="empty">{{ $t('Die erste Wertung wird gerade berechnet (alle 15 Minuten).') }}</p>
      <template v-else>
        <div class="strip">
          <span v-if="tab === 'players' && myRank()" class="mine" v-html="$tr(`Dein Platz <b>${myRank()}</b> von ${players.length}`)" />
          <button v-if="tab === 'players' && myRank() && !demo" type="button" class="mineBtn" @click="shareRank">{{ $t('Platz teilen') }}</button>
          <span v-if="tab === 'players' && chase" class="chase">{{ chase.score - (myScore ?? 0) === 1 ? $t(`Nächster Rivale: ${$t(chase.colossus)}, noch 1 Punkt`) : $t(`Nächster Rivale: ${$t(chase.colossus)}, noch ${fmt(chase.score - (myScore ?? 0))} Punkte`) }}</span>
          <span v-if="tab === 'herds' && myHerdRank" class="mine" v-html="$tr(`Deine Herde: Platz <b>${myHerdRank}</b> von ${herdRows.length}`)" />
          <span v-if="tab === 'tower' && myTowerRank" class="mine" v-html="$tr(`Dein Platz <b>${myTowerRank}</b> von ${towerList().length}`)" />
          <span v-if="tab === 'herds'" class="sortseg" role="group" :aria-label="$t('Sortierung')">
            <button :class="{ on: herdSort === 'score' }" :aria-pressed="herdSort === 'score'" @click="herdSort = 'score'">{{ $t('Nach Punkten') }}</button>
            <button :class="{ on: herdSort === 'boss' }" :aria-pressed="herdSort === 'boss'" @click="herdSort = 'boss'">{{ $t('Nach Uralten') }}</button>
          </span>
          <span v-if="tab === 'players' && myHerdId && !demo" class="sortseg scope" role="group" :aria-label="$t('Anzeigen')">
            <button :class="{ on: scope === 'all' }" :aria-pressed="scope === 'all'" @click="scope = 'all'">{{ $t('Alle') }}</button>
            <button :class="{ on: scope === 'herd' }" :aria-pressed="scope === 'herd'" @click="scope = 'herd'">{{ $t('Meine Herde') }}</button>
          </span>
          <button v-if="tab === 'players' && !demo" :class="['rivbtn', { on: showRivals }]" :title="$t('Rivalen sind computergesteuerte Kolosse. Sie zählen nicht für Belohnungen.')" @click="toggleRivals"><Bot :size="13" /> {{ $t('Rivalen') }}</button>
          <span class="find">
            <input v-model="q" type="search" :placeholder="$t('Suchen …')" :aria-label="$t('Name oder Herde suchen')" autocomplete="off" spellcheck="false" />
            <button v-if="hasMine && !demo" type="button" class="mineBtn" @click="jumpMine">{{ $t('Mein Platz') }}</button>
          </span>
          <span class="stand">{{ $t(`Stand ${time(data.updatedAt)} · Punkte = investierte Rohstoffe in Tausend`) }} · {{ agoText }}</span>
        </div>
        <p v-if="tab === 'players' && movers.length && !demo" class="movers" role="status">
          <ArrowUp :size="13" /> {{ $t('Aufsteiger der Woche:') }}
          <span v-for="m in movers" :key="m.uid" :class="{ me: m.uid === myId }"><b>{{ m.name }}</b> +{{ m.delta }}</span>
        </p>
        <template v-if="tab === 'players'">
          <div v-if="players.length >= 3 && !qn && scope === 'all'" class="podium">
            <div v-for="i in [1, 0, 2]" :key="i" :class="['pod', 'p' + (i + 1), { me: players[i].uid === myId, rival: isRival(players[i].uid) }]">
              <span :class="['medal', 'm' + (i + 1)]">{{ i + 1 }}</span>
              <b class="pn"><Bot v-if="isRival(players[i].uid)" :size="12" class="bot" /> {{ players[i].name }}</b>
              <small v-if="players[i].herdTag" class="tag">[{{ players[i].herdTag }}]</small>
              <small>{{ isRival(players[i].uid) ? $t(`Rivale · ${$t(players[i].colossus)}`) : players[i].colossus }}</small>
              <strong class="sc">{{ fmt(players[i].score) }}</strong>
            </div>
          </div>
          <ol class="plist">
            <li v-for="{ p, i } in playerRows" :key="p.uid" :class="{ me: p.uid === myId, rival: isRival(p.uid) }">
              <span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span>
              <span class="who"><Bot v-if="isRival(p.uid)" :size="13" class="bot" /><span v-if="p.herdTag" class="tag">[{{ p.herdTag }}]</span> {{ p.name }}<span v-if="!isRival(p.uid) && moved(p.uid)" :class="['mv', (moved(p.uid) ?? 0) > 0 ? 'up' : 'down']" :title="$t('Rangänderung seit der Vorwoche')"><ArrowUp v-if="(moved(p.uid) ?? 0) > 0" :size="11" /><ArrowDown v-else :size="11" />{{ Math.abs(moved(p.uid) ?? 0) }}</span><small>{{ isRival(p.uid) ? $t(`Rivale · ${$t(p.colossus)}`) : p.colossus }}</small></span>
              <strong class="sc">{{ fmt(p.score) }}</strong>
              <span class="chips">
                <span :title="$t('Bauwert')"><Hammer :size="12" />{{ fmt(p.build) }}</span>
                <span :title="$t('Genwert')"><Dna :size="12" />{{ fmt(p.genes) }}</span>
                <span :title="$t('Armeewert')"><Rocket :size="12" />{{ fmt(p.army) }}</span>
                <span :title="$t('Raubzüge')"><Skull :size="12" />{{ p.raids }}</span>
              </span>
            </li>
          </ol>
          <p v-if="qn && !playerRows.length" class="empty">{{ $t('Niemand gefunden.') }}</p>
          <p v-else-if="scope === 'herd' && !playerRows.length" class="empty">{{ $t('Deine Herde steht noch nicht in der Wertung.') }}</p>
          <button v-if="myRank() && !demo && !qn" type="button" class="pinme" @click="jumpMine"><LocateFixed :size="14" /> {{ $t(`Zu mir springen: Platz ${myRank()} von ${players.length}`) }}</button>
        </template>
        <p v-if="tab === 'tower' && !towerList().length" class="empty">{{ $t('Noch hat niemand den Leerenturm bestiegen.') }}</p>
        <table v-else-if="tab === 'tower'">
          <thead><tr><th class="no">#</th><th>{{ $t('Kommandant') }}</th><th class="num">{{ $t('Höchste Etage') }}</th></tr></thead>
          <tbody>
            <tr v-for="{ p, i } in towerShown" :key="p.uid" :class="{ me: p.uid === myId, top: i < 3 }">
              <td class="no"><span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span></td>
              <td class="who"><span v-if="p.herdTag" class="tag">[{{ p.herdTag }}]</span> {{ p.name }}</td><td class="num sc">{{ p.tower }}</td>
            </tr>
          </tbody>
        </table>
        <table v-else-if="tab === 'herds'">
          <thead><tr><th class="no">#</th><th>{{ $t('Herde') }}</th><th class="num">{{ $t('Mitglieder') }}</th><th class="num" :title="$t('Bezwungene Stufen auf der Leiter der Uralten, alle Mitglieder zusammen')">{{ $t('Uralte (Stufen)') }}</th><th class="num">{{ $t('Punkte') }}</th></tr></thead>
          <tbody>
            <tr v-for="{ h, i } in herdShown" :key="h.id" :class="{ me: h.id === myHerdId, top: i < 3 }">
              <td class="no"><span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span></td>
              <td class="who"><P6Banner v-if="h.banner" :banner="h.banner" size="xs" /> <span class="tag">[{{ h.tag }}]</span> {{ h.name }}</td>
              <td class="num">{{ h.members }}</td><td class="num" :title="$t(`${h.bossKills} Erlegungen, ${h.bossTier ?? 0} bezwungene Stufen`)">{{ bossOf(h) }}</td><td class="num sc">{{ fmt(h.score) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,3,10,0.66); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(760px, 100%); max-height: 100%; overflow-y: auto; overflow-x: hidden; box-sizing: border-box; padding: 16px 18px; border-radius: 20px; color: var(--text); font: 13px var(--font);
  background: linear-gradient(160deg, rgba(26,24,60,0.9), rgba(8,11,28,0.95)); border: 1px solid rgba(255,215,106,0.35); box-shadow: 0 18px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08); }
.x { position: absolute; top: 10px; right: 10px; display: grid; place-items: center; width: 32px; height: 32px; padding: 0 !important; border-radius: 10px; }
h2 { display: flex; align-items: center; gap: 8px; margin: 0 40px 10px 0; font-family: var(--display); color: var(--gold); font-size: 19px; }
h2 small { font: 600 12px var(--font); color: var(--muted); }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.tabs button { padding: 6px 12px; border-radius: 999px; font-size: 12.5px; }
.tabs button.on { border-color: var(--gold); color: var(--gold); box-shadow: 0 0 14px rgba(255,215,106,0.2); }
.meta, .empty { margin: 4px 0 8px; color: var(--muted); font-size: 12px; }
table { width: 100%; border-collapse: collapse; table-layout: auto; }
th, td { text-align: left; padding: 6px 6px; border-bottom: 1px solid rgba(120,160,255,0.12); vertical-align: middle; }
th { color: #9fb4ff; font-weight: 600; font-size: 11.5px; white-space: nowrap; }
.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.no { width: 38px; text-align: center; }
.medal { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; font: 700 12px var(--display); color: var(--muted); background: rgba(255,255,255,0.05); }
.medal.m1 { color: #1a1204; background: linear-gradient(135deg, #fff0a8, #ffb020); box-shadow: 0 0 10px rgba(255,200,80,0.5); }
.medal.m2 { color: #10131a; background: linear-gradient(135deg, #f0f4ff, #9aa8c8); }
.medal.m3 { color: #1a0e06; background: linear-gradient(135deg, #ffd0a0, #c0763a); }
.who { min-width: 0; overflow-wrap: anywhere; }
td small { display: block; color: var(--muted); font-size: 11px; }
td small.mob { display: none; }
tr.top td { background: rgba(255,215,106,0.05); }
tr.me td { background: rgba(125,255,176,0.12); }
.tag { color: var(--mint); }
.fame h3 { margin: 10px 0 6px; color: var(--gold); font-size: 14px; font-family: var(--display); }
.recs, .firsts { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.recs li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 7px 10px; border-radius: 12px; background: rgba(255,215,106,0.06); border: 1px solid rgba(255,215,106,0.18); }
.recs li span { color: var(--muted); font-size: 12px; } .recs li em { font-style: normal; color: var(--gold); font-weight: 700; font-variant-numeric: tabular-nums; }
.firsts li { padding: 7px 10px; border-radius: 12px; background: rgba(255,215,106,0.06); border: 1px solid rgba(255,215,106,0.18); }
.firsts span { color: var(--muted); font-size: 11px; margin-right: 6px; }
.sc { font-weight: 700; color: var(--gold); }
.strip { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 2px 0 10px; }
.find { display: inline-flex; gap: 6px; align-items: center; }
.find input { width: 130px; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 999px; padding: 4px 10px; font-size: 12px; min-width: 0; }
.mineBtn { padding: 3px 10px; border-radius: 999px; font-size: 11.5px; border-color: rgba(125,255,176,0.45); color: var(--mint); }
.stand { color: var(--muted); font-size: 11.5px; }
.mine { padding: 3px 10px; border-radius: 999px; background: rgba(125,255,176,0.12); border: 1px solid rgba(125,255,176,0.35); color: var(--mint); font-size: 12px; white-space: nowrap; }
.mine b { font-family: var(--display); }
.movers { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 0 0 8px; font-size: 12px; color: var(--mint); }
.movers svg { vertical-align: -2px; }
.movers span { color: var(--text); } .movers span.me { color: var(--mint); } .movers b { font-weight: 600; }
.mv { display: inline-flex; align-items: center; gap: 1px; margin-left: 6px; font-size: 10.5px; font-weight: 700; vertical-align: 1px; }
.mv.up { color: var(--mint); } .mv.down { color: #ff9a9a; }
.pinme { position: sticky; bottom: 0; justify-self: center; display: flex; align-items: center; gap: 6px; margin: 8px auto 0; padding: 6px 14px; border-radius: 999px; font-size: 12px; border-color: rgba(125,255,176,0.5); color: var(--mint); background: rgba(8,11,28,0.92); backdrop-filter: blur(8px); }
.chase { padding: 3px 10px; border-radius: 999px; background: rgba(127,227,255,0.08); border: 1px solid rgba(127,227,255,0.3); color: var(--cyan); font-size: 12px; }
.sortseg { display: inline-flex; gap: 4px; margin-left: auto; }
.sortseg button { padding: 3px 10px; border-radius: 999px; font-size: 11.5px; }
.sortseg button.on { border-color: var(--gold); color: var(--gold); }
.rivbtn { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; padding: 4px 10px !important; border-radius: 999px !important; font-size: 11.5px; opacity: 0.7; }
.rivbtn.on { opacity: 1; border-color: rgba(127,227,255,0.5); color: var(--cyan); }
.plist li.rival { background: rgba(127,227,255,0.035); border-style: dashed; }
.plist li.rival .who { font-weight: 500; color: #c6d4f5; }
.pod.rival { border-style: dashed; }
.bot { color: var(--cyan); vertical-align: -2px; margin-right: 3px; }
.podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; align-items: end; gap: 8px; margin-bottom: 10px; }
.pod { display: grid; justify-items: center; gap: 3px; min-width: 0; padding: 12px 6px 10px; border-radius: 16px; text-align: center; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); }
.pod.p1 { padding-top: 18px; padding-bottom: 14px; background: linear-gradient(180deg, rgba(255,215,106,0.18), rgba(255,215,106,0.04)); border-color: rgba(255,215,106,0.5); box-shadow: 0 0 22px rgba(255,200,80,0.18); }
.pod.p2 { background: linear-gradient(180deg, rgba(190,205,240,0.12), rgba(190,205,240,0.03)); }
.pod.p3 { background: linear-gradient(180deg, rgba(220,140,80,0.14), rgba(220,140,80,0.03)); }
.pod.me { outline: 2px solid rgba(125,255,176,0.6); }
.pod .medal { width: 30px; height: 30px; font-size: 14px; }
.pod .pn { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.pod small { color: var(--muted); font-size: 11px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pod .sc { font-size: 15px; font-family: var(--display); }
.plist { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.plist li { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; column-gap: 10px; row-gap: 4px; align-items: center; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(120,160,255,0.1); }
.plist li.me { background: rgba(125,255,176,0.1); border-color: rgba(125,255,176,0.4); }
.plist .who { font-weight: 600; }
.plist .who small { display: block; font-weight: 400; color: var(--muted); font-size: 11px; }
.plist .sc { font-family: var(--display); font-size: 14px; }
.chips { grid-column: 2 / -1; display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.chips span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.chips svg { color: #9fb4ff; flex: none; }
@media (max-width: 600px) {
  .modal { padding: 14px 12px; }
  .tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
  .tabs button { min-width: 0; padding: 7px 0; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  th, td { padding: 6px 4px; }
  .recs li { grid-template-columns: 1fr auto; } .recs li span { grid-column: 1 / -1; }
}
</style>
