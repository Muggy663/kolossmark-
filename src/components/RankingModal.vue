<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { doc, onSnapshot } from 'firebase/firestore'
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

const medal = (i: number) => ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`
const time = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const towerList = () => (data.value?.players ?? []).filter((p) => (p.tower ?? 0) > 0).sort((a, b) => (b.tower ?? 0) - (a.tower ?? 0))
const myRank = () => (data.value?.players.findIndex((p) => p.uid === props.myId) ?? -1) + 1
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal">
      <button class="x" @click="emit('close')">×</button>
      <h2>🏆 Ranglisten · Seraph-7</h2>
      <nav class="tabs">
        <button :class="{ on: tab === 'players' }" @click="tab = 'players'">Kommandanten</button>
        <button :class="{ on: tab === 'herds' }" @click="tab = 'herds'">Herden</button>
        <button :class="{ on: tab === 'tower' }" data-tab="tower" @click="tab = 'tower'">Leerenturm</button>
        <button :class="{ on: tab === 'fame' }" @click="tab = 'fame'">🏛 Ruhmeshalle</button>
      </nav>
      <section v-if="tab === 'fame'" class="fame">
        <h3>Rekorde</h3>
        <ul v-if="data" class="recs">
          <li v-if="best('raids')">⚔ Meiste Raubzüge: <b>{{ best('raids')!.name }}</b> ({{ fmt(best('raids')!.raids) }})</li>
          <li v-if="best('army')">🚀 Größte Armee: <b>{{ best('army')!.name }}</b> ({{ fmt(best('army')!.army) }})</li>
          <li v-if="best('genes')">🧬 Weitestes Genom: <b>{{ best('genes')!.name }}</b> ({{ fmt(best('genes')!.genes) }})</li>
          <li v-if="best('build')">🏗 Größte Stadt: <b>{{ best('build')!.name }}</b> ({{ fmt(best('build')!.build) }})</li>
        </ul>
        <h3>Erstleistungen</h3>
        <p v-if="!fame.length" class="empty">Noch keine Einträge – wer ist der Erste?</p>
        <ul v-else class="firsts"><li v-for="f in fame" :key="f.at + f.text"><span>{{ day(f.at) }}</span> {{ f.text }}</li></ul>
      </section>
      <p v-else-if="!data" class="empty">Die erste Wertung wird gerade berechnet (alle 15 Minuten).</p>
      <template v-else>
        <p class="meta">Stand {{ time(data.updatedAt) }} · Punkte = investierte Rohstoffe in Tausend<template v-if="tab === 'players' && myRank()"> · Dein Platz: <strong>{{ myRank() }}</strong></template></p>
        <table v-if="tab === 'players'">
          <thead><tr><th>#</th><th>Kommandant</th><th>Bau</th><th>Gene</th><th>Armee</th><th>Raubzüge</th><th>Punkte</th></tr></thead>
          <tbody>
            <tr v-for="(p, i) in data.players" :key="p.uid" :class="{ me: p.uid === myId, top: i < 3 }">
              <td>{{ medal(i) }}</td>
              <td><span v-if="p.herdTag" class="tag">[{{ p.herdTag }}]</span> {{ p.name }}<small>{{ p.colossus }}</small></td>
              <td>{{ fmt(p.build) }}</td><td>{{ fmt(p.genes) }}</td><td>{{ fmt(p.army) }}</td><td>{{ p.raids }}</td>
              <td class="sc">{{ fmt(p.score) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="tab === 'tower' && !towerList().length" class="empty">Noch hat niemand den Leerenturm bestiegen.</p>
        <table v-else-if="tab === 'tower'">
          <thead><tr><th>#</th><th>Kommandant</th><th>Höchste Etage</th></tr></thead>
          <tbody>
            <tr v-for="(p, i) in towerList()" :key="p.uid" :class="{ me: p.uid === myId, top: i < 3 }">
              <td>{{ medal(i) }}</td><td><span v-if="p.herdTag" class="tag">[{{ p.herdTag }}]</span> {{ p.name }}</td><td class="sc">{{ p.tower }}</td>
            </tr>
          </tbody>
        </table>
        <table v-else>
          <thead><tr><th>#</th><th>Herde</th><th>Mitglieder</th><th>🔥 Urkoloss</th><th>Punkte</th></tr></thead>
          <tbody>
            <tr v-for="(h, i) in data.herds" :key="h.id" :class="{ me: h.id === myHerdId, top: i < 3 }">
              <td>{{ medal(i) }}</td><td><span class="tag">[{{ h.tag }}]</span> {{ h.name }}</td>
              <td>{{ h.members }}</td><td>{{ h.bossKills }}</td><td class="sc">{{ fmt(h.score) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.7); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(760px, 100%); max-height: 100%; overflow-y: auto; background: #0a0f24; border: 1px solid #ffd76a;
  border-radius: 12px; padding: 18px; color: #dfe7ff; font: 13px var(--font); box-sizing: border-box; box-shadow: 0 0 50px rgba(255,215,106,0.15); }
.x { position: absolute; top: 10px; right: 12px; background: none; border: none; color: #dfe7ff; font-size: 22px; cursor: pointer; }
h2 { margin: 0 0 10px; color: #ffd76a; }
.tabs { display: flex; gap: 6px; margin-bottom: 8px; }
.tabs button { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 6px; padding: 6px 12px; cursor: pointer; }
.tabs button.on { border-color: #ffd76a; color: #ffd76a; }
.meta, .empty { opacity: 0.7; font-size: 12px; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid rgba(120,160,255,0.12); }
th { color: #9fb4ff; font-weight: 600; font-size: 12px; }
td small { display: block; opacity: 0.55; font-size: 11px; }
tr.top td { background: rgba(255,215,106,0.05); }
tr.me td { background: rgba(125,255,176,0.12); }
.tag { color: #7dffb0; }
.fame h3 { margin: 10px 0 4px; color: #ffd76a; font-size: 14px; }
.recs, .firsts { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; }
.recs li, .firsts li { padding: 6px 9px; border-radius: 10px; background: rgba(255,215,106,0.06); border: 1px solid rgba(255,215,106,0.18); }
.firsts span { color: var(--muted); font-size: 11px; margin-right: 6px; }
.sc { font-weight: 700; color: #ffd76a; }
@media (max-width: 600px) { th:nth-child(3), td:nth-child(3), th:nth-child(4), td:nth-child(4), th:nth-child(5), td:nth-child(5) { display: none; } }
</style>
