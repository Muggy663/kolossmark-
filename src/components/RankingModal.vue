<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { doc, onSnapshot } from 'firebase/firestore'
import { Trophy, X } from 'lucide-vue-next'
import { db } from '../firebase'
import { WORLD_ID } from '../shared/world'
import type { Rankings } from '../shared/ranking'
import { fmt } from '../format'

const props = defineProps<{ myId: string; myHerdId: string | null }>()
const emit = defineEmits<{ close: [] }>()

const tab = ref<'players' | 'herds' | 'tower' | 'fame'>('players')
// Ruhmeshalle: Erstleistungen
const fame = ref<{ text: string; at: number }[]>([])
const unsubFame = onSnapshot(doc(db, 'world', WORLD_ID, 'meta', 'fame'), (s) => { fame.value = Object.values((s.data()?.firsts ?? {}) as Record<string, { text: string; at: number }>).sort((a, b) => a.at - b.at) })
onBeforeUnmount(() => unsubFame())
const day = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
/** Rekorde aus der Rangliste. */
const best = (key: 'raids' | 'army' | 'genes' | 'build') => data.value?.players.slice().sort((a, b) => b[key] - a[key])[0] ?? null
const data = ref<Rankings | null>(null)
const unsub = onSnapshot(doc(db, 'world', WORLD_ID, 'meta', 'rankings'), (s) => { data.value = s.exists() ? (s.data() as Rankings) : null })
onBeforeUnmount(() => unsub())

const time = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const towerList = () => (data.value?.players ?? []).filter((p) => (p.tower ?? 0) > 0).sort((a, b) => (b.tower ?? 0) - (a.tower ?? 0))
const myRank = () => (data.value?.players.findIndex((p) => p.uid === props.myId) ?? -1) + 1
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal rank">
      <button class="x" title="Schließen" @click="emit('close')"><X :size="18" /></button>
      <h2><Trophy :size="19" /> Ranglisten · Seraph-7</h2>
      <nav class="tabs">
        <button :class="{ on: tab === 'players' }" @click="tab = 'players'">Kommandanten</button>
        <button :class="{ on: tab === 'herds' }" @click="tab = 'herds'">Herden</button>
        <button :class="{ on: tab === 'tower' }" data-tab="tower" @click="tab = 'tower'">Leerenturm</button>
        <button :class="{ on: tab === 'fame' }" @click="tab = 'fame'">Ruhmeshalle</button>
      </nav>
      <section v-if="tab === 'fame'" class="fame">
        <h3>Rekorde</h3>
        <ul v-if="data" class="recs">
          <li v-if="best('raids')"><span>Meiste Raubzüge</span><b>{{ best('raids')!.name }}</b><em>{{ fmt(best('raids')!.raids) }}</em></li>
          <li v-if="best('army')"><span>Größte Armee</span><b>{{ best('army')!.name }}</b><em>{{ fmt(best('army')!.army) }}</em></li>
          <li v-if="best('genes')"><span>Weitestes Genom</span><b>{{ best('genes')!.name }}</b><em>{{ fmt(best('genes')!.genes) }}</em></li>
          <li v-if="best('build')"><span>Größte Stadt</span><b>{{ best('build')!.name }}</b><em>{{ fmt(best('build')!.build) }}</em></li>
        </ul>
        <h3>Erstleistungen</h3>
        <p v-if="!fame.length" class="empty">Noch keine Einträge. Wer ist der Erste?</p>
        <ul v-else class="firsts"><li v-for="f in fame" :key="f.at + f.text"><span>{{ day(f.at) }}</span> {{ f.text }}</li></ul>
      </section>
      <p v-else-if="!data" class="empty">Die erste Wertung wird gerade berechnet (alle 15 Minuten).</p>
      <template v-else>
        <p class="meta">Stand {{ time(data.updatedAt) }} · Punkte = investierte Rohstoffe in Tausend<template v-if="tab === 'players' && myRank()"> · Dein Platz: <strong>{{ myRank() }}</strong></template></p>
        <table v-if="tab === 'players'">
          <thead><tr><th class="no">#</th><th>Kommandant</th><th class="num hm">Bau</th><th class="num hm">Gene</th><th class="num hm">Armee</th><th class="num">Raubzüge</th><th class="num">Punkte</th></tr></thead>
          <tbody>
            <tr v-for="(p, i) in data.players" :key="p.uid" :class="{ me: p.uid === myId, top: i < 3 }">
              <td class="no"><span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span></td>
              <td class="who"><span v-if="p.herdTag" class="tag">[{{ p.herdTag }}]</span> {{ p.name }}<small>{{ p.colossus }}</small><small class="mob">Bau {{ fmt(p.build) }} · Gene {{ fmt(p.genes) }} · Armee {{ fmt(p.army) }}</small></td>
              <td class="num hm">{{ fmt(p.build) }}</td><td class="num hm">{{ fmt(p.genes) }}</td><td class="num hm">{{ fmt(p.army) }}</td><td class="num">{{ p.raids }}</td>
              <td class="num sc">{{ fmt(p.score) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="tab === 'tower' && !towerList().length" class="empty">Noch hat niemand den Leerenturm bestiegen.</p>
        <table v-else-if="tab === 'tower'">
          <thead><tr><th class="no">#</th><th>Kommandant</th><th class="num">Höchste Etage</th></tr></thead>
          <tbody>
            <tr v-for="(p, i) in towerList()" :key="p.uid" :class="{ me: p.uid === myId, top: i < 3 }">
              <td class="no"><span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span></td>
              <td class="who"><span v-if="p.herdTag" class="tag">[{{ p.herdTag }}]</span> {{ p.name }}</td><td class="num sc">{{ p.tower }}</td>
            </tr>
          </tbody>
        </table>
        <table v-else-if="tab === 'herds'">
          <thead><tr><th class="no">#</th><th>Herde</th><th class="num">Mitglieder</th><th class="num">Urkoloss</th><th class="num">Punkte</th></tr></thead>
          <tbody>
            <tr v-for="(h, i) in data.herds" :key="h.id" :class="{ me: h.id === myHerdId, top: i < 3 }">
              <td class="no"><span :class="['medal', i < 3 ? 'm' + (i + 1) : '']">{{ i + 1 }}</span></td>
              <td class="who"><span class="tag">[{{ h.tag }}]</span> {{ h.name }}</td>
              <td class="num">{{ h.members }}</td><td class="num">{{ h.bossKills }}</td><td class="num sc">{{ fmt(h.score) }}</td>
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
@media (max-width: 600px) {
  .modal { padding: 14px 12px; }
  th.hm, td.hm { display: none; }
  td small.mob { display: block; }
  th, td { padding: 6px 4px; }
  .recs li { grid-template-columns: 1fr auto; } .recs li span { grid-column: 1 / -1; }
}
</style>
