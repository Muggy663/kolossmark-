<script setup lang="ts">
import { onBeforeUnmount, reactive, ref } from 'vue'
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { api, db, errMsg, type AdminHerdChat, type WipePreview, type CostReport, type AbuseReport } from '../firebase'
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUS } from '../shared/community'
import { FUNNEL_STEPS } from '../shared/funnel'
import P1PowerLog from './P1PowerLog.vue'

const emit = defineEmits<{ close: [] }>()
const tab = ref<'feedback' | 'chat' | 'tools' | 'funnel'>('feedback')
const error = ref('')
const info = ref('')
async function run(fn: () => Promise<unknown>, ok = '') {
  error.value = ''; info.value = ''
  try { await fn(); info.value = ok } catch (e) { error.value = errMsg(e) }
}

interface Item { id: string; authorName: string; category: string; title: string; text: string; status: string; votes: number; reply?: string; version?: string; device?: string; createdAt: number }
const items = ref<Item[]>([])
const replies = reactive<Record<string, string>>({})
const unsub = onSnapshot(query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(200)), (s) => {
  items.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Item, 'id'>) }))
  for (const i of items.value) if (replies[i.id] === undefined) replies[i.id] = i.reply ?? ''
})
onBeforeUnmount(() => unsub())
// Browser-Kennstring liegt geschützt unter feedback/<id>/private/meta (nur Admin), wird erst auf Wunsch geladen
const devFull = reactive<Record<string, string>>({})
async function loadDevice(id: string) {
  await run(async () => { devFull[id] = String((await getDoc(doc(db, 'feedback', id, 'private', 'meta'))).data()?.device ?? '–') })
}
const filter = ref('offen')
const shown = () => items.value.filter((i) => filter.value === 'alle' || (filter.value === 'offen' ? ['neu', 'geprueft'].includes(i.status) : i.status === filter.value))
const cat = (k: string) => FEEDBACK_CATEGORIES.find((c) => c.key === k)?.label ?? k

const chats = ref<AdminHerdChat[]>([])
async function loadChats() { await run(async () => { chats.value = (await api.adminListChats()).data.herds }) }
async function delMsg(h: AdminHerdChat, id: string) {
  await run(() => api.adminDeleteMessage({ herdId: h.id, msgId: id }), 'Nachricht gelöscht.')
  h.messages = h.messages.filter((m) => m.id !== id)
}
// ── Betrieb
type Usage = Awaited<ReturnType<typeof api.adminUsage>>['data']
const usage = ref<Usage | null>(null)
async function loadUsage() { await run(async () => { usage.value = (await api.adminUsage()).data }) }
const topCalls = (c: Record<string, number>) => Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6)
const limitInput = ref(300000)
const grant = reactive({ name: '', erz: 0, kristall: 0, plasma: 0, chronit: 0, reason: '' })
const tickerText = ref('')
const testerMail = ref('')
// ── p11: Kostenbericht und Missbrauchsmeldungen (nur auf Knopfdruck)
const cost = ref<CostReport | null>(null)
const costAll = ref(false)
async function loadCost() { await run(async () => { cost.value = (await api.adminCostReport()).data }) }
const eur = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
const abuse = ref<AbuseReport | null>(null)
async function loadAbuse() { await run(async () => { abuse.value = (await api.adminAbuseReport()).data }) }
// ── Wipe (Neues Zeitalter)
const wipe = ref<WipePreview | null>(null)
const wipeBusy = ref(false)
async function loadWipe() { wipeBusy.value = true; await run(async () => { wipe.value = (await api.adminWipePreview()).data }); wipeBusy.value = false }
async function setWipe(on: boolean) {
  if (on && !window.confirm('Wipe wirklich AKTIVIEREN? Am 31.12.2026 um 23:59 Uhr werden alle Spielstände zurückgesetzt (vorher Sicherung).')) return
  await run(async () => { await api.adminWipeConfig({ enabled: on }); wipe.value = (await api.adminWipePreview()).data }, on ? 'Wipe ist AKTIV.' : 'Wipe ist AUS.')
}
const wipeAtText = (t: number) => new Date(t).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' })
// ── Einsteiger
type Funnel = Awaited<ReturnType<typeof api.adminFunnel>>['data']
const funnel = ref<Funnel | null>(null)
async function loadFunnel() { await run(async () => { funnel.value = (await api.adminFunnel()).data }) }
const stepLabel = (k: string) => FUNNEL_STEPS.find((x) => x.key === k)?.label ?? k
const pct = (n: number) => funnel.value?.total ? Math.round((n / funnel.value.total) * 100) : 0
const date = (t: number) => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal">
      <button class="x" @click="emit('close')">×</button>
      <h2>🛠 Admin</h2>
      <nav class="tabs">
        <button :class="{ on: tab === 'feedback' }" @click="tab = 'feedback'">Community-Tafel</button>
        <button :class="{ on: tab === 'chat' }" @click="tab = 'chat'; loadChats()">Chat-Moderation</button>
        <button :class="{ on: tab === 'tools' }" @click="tab = 'tools'; loadUsage()">Werkzeuge & Betrieb</button>
        <button :class="{ on: tab === 'funnel' }" @click="tab = 'funnel'; loadFunnel()">Einsteiger</button>
      </nav>
      <p v-if="error" class="err">{{ error }}</p>
      <p v-if="info" class="ok">{{ info }}</p>

      <section v-if="tab === 'feedback'">
        <select v-model="filter">
          <option value="offen">Offen (neu/geprüft)</option><option value="alle">Alle</option>
          <option v-for="(s, k) in FEEDBACK_STATUS" :key="k" :value="k">{{ s.label }}</option>
        </select>
        <ul class="list">
          <li v-for="i in shown()" :key="i.id">
            <div class="meta">{{ cat(i.category) }} · ▲{{ i.votes }} · {{ i.authorName }} · {{ date(i.createdAt) }} · v{{ i.version }}</div>
            <strong>{{ i.title }}</strong>
            <p>{{ i.text }}</p>
            <p v-if="i.device" class="dev">{{ devFull[i.id] || i.device }} <button v-if="!devFull[i.id]" type="button" class="devmore" @click="loadDevice(i.id)">Details</button></p>
            <div class="row">
              <select :value="i.status" @change="run(() => api.adminSetFeedback({ id: i.id, status: ($event.target as HTMLSelectElement).value }), 'Status gespeichert.')">
                <option v-for="(s, k) in FEEDBACK_STATUS" :key="k" :value="k">{{ s.label }}</option>
              </select>
              <input v-model="replies[i.id]" placeholder="Antwort an die Community (optional)" />
              <button @click="run(() => api.adminSetFeedback({ id: i.id, status: i.status, reply: replies[i.id] }), 'Antwort gespeichert.')">Antworten</button>
              <button class="del" @click="run(() => api.adminDeleteFeedback({ id: i.id }), 'Gelöscht.')">Löschen</button>
            </div>
          </li>
          <li v-if="!shown().length" class="empty">Nichts zu tun 🎉</li>
        </ul>
      </section>

      <section v-else-if="tab === 'chat'">
        <button @click="loadChats">↻ Neu laden</button>
        <div v-for="h in chats" :key="h.id" class="herd">
          <h3>[{{ h.tag }}] {{ h.name }} <small>{{ h.members }} Mitglieder</small></h3>
          <p v-if="!h.messages.length" class="empty">Keine Nachrichten.</p>
          <div v-for="m in h.messages" :key="m.id" class="msg">
            <span class="n">{{ m.name }}</span> <span class="t">{{ date(m.at) }}</span>
            <span class="txt">{{ m.text }}</span>
            <button class="del" @click="delMsg(h, m.id)">✕</button>
          </div>
        </div>
      </section>

      <section v-else-if="tab === 'funnel'">
        <p class="meta">Spieler der letzten 60 Tage. Gezählt wird nur aus dem Spielstand, ohne Tracking. Jeder Schritt zählt für sich.</p>
        <button @click="loadFunnel">↻ Neu laden</button>
        <div v-if="funnel" class="funnel">
          <div v-for="s in FUNNEL_STEPS" :key="s.key" class="fstep">
            <span class="fl">{{ s.label }}</span>
            <span class="fbar"><i :style="{ width: pct(funnel.counts[s.key] ?? 0) + '%' }" /></span>
            <b>{{ funnel.counts[s.key] ?? 0 }}</b><small>{{ pct(funnel.counts[s.key] ?? 0) }} %</small>
          </div>
          <table class="use">
            <tr><th>Spieler</th><th>Angemeldet</th><th>Zuletzt da</th><th>Herkunft</th><th>Weitester Schritt</th></tr>
            <tr v-for="r in funnel.rows" :key="r.name + r.joinedAt"><td>{{ r.name }}<small v-if="r.dormant"> ({{ r.dormant }})</small></td><td>{{ date(r.joinedAt) }}</td><td>{{ date(r.lastAt) }}</td><td>{{ r.source ?? '–' }}</td><td>{{ stepLabel(r.reached) }}</td></tr>
          </table>
        </div>
      </section>

      <section v-else>
        <button @click="run(async () => { const r = await api.refreshRankings(); info = `Ranglisten neu berechnet (${r.data.players} Spieler).` })">🏆 Ranglisten jetzt neu berechnen</button>

        <h3>📊 Nutzung (letzte 14 Tage)</h3>
        <button @click="loadUsage">↻ Neu laden</button>
        <table v-if="usage" class="use">
          <tr><th>Tag</th><th>Aufrufe</th><th>Spieler</th><th>Häufigste Funktionen</th></tr>
          <tr v-for="d in usage.days" :key="d.day"><td>{{ d.day }}</td><td>{{ d.total.toLocaleString('de-DE') }}</td><td>{{ d.users }}</td>
            <td class="fn">{{ topCalls(d.calls).map(([k, n]) => `${k} ${n}`).join(' · ') }}</td></tr>
        </table>

        <h3>💶 Wochenbericht Kosten (Schätzung)</h3>
        <p class="hint">Aufrufe je Funktion aus den Tageszählern. Lese-/Schreibzugriffe und Euro sind grobe Richtwerte (Firestore-Preise Frankfurt), keine Rechnung.</p>
        <div class="row"><button @click="loadCost">Bericht laden</button><label><input v-model="costAll" type="checkbox" /> alle Funktionen statt Top 10</label></div>
        <div v-if="cost" class="costbox">
          <table class="use">
            <tr><th>Woche</th><th>Tage</th><th>Aufrufe</th><th>Lesen ≈</th><th>Schreiben ≈</th><th>Kosten ≈</th></tr>
            <tr v-for="w in [cost.now, cost.prev]" :key="w.week"><td>{{ w.week }}</td><td>{{ w.days }}</td><td>{{ w.total.toLocaleString('de-DE') }}</td><td>{{ w.reads.toLocaleString('de-DE') }}</td><td>{{ w.writes.toLocaleString('de-DE') }}</td><td>{{ eur(w.eur.total) }}</td></tr>
          </table>
          <table class="use">
            <tr><th>Funktion</th><th>Aufrufe</th><th>Lesen ≈</th><th>Schreiben ≈</th><th>Vorwoche</th></tr>
            <tr v-for="r in (costAll ? cost.now.rows : cost.now.top)" :key="r.fn"><td>{{ r.fn }}</td><td>{{ r.calls.toLocaleString('de-DE') }}</td><td>{{ r.reads.toLocaleString('de-DE') }}</td><td>{{ r.writes.toLocaleString('de-DE') }}</td><td>{{ (cost.prev.rows.find((x) => x.fn === r.fn)?.calls ?? 0).toLocaleString('de-DE') }}</td></tr>
          </table>
          <p class="meta">{{ cost.note }}</p>
        </div>

        <h3>🚩 Missbrauchsmeldungen</h3>
        <p class="hint">Verdächtige Muster aus vorhandenen Daten (Geschenke, Handel, abgewiesene Aufrufe, Minispiel). Nur Hinweise, kein Beweis.</p>
        <button @click="loadAbuse">Jetzt prüfen</button>
        <ul v-if="abuse" class="list">
          <li v-for="(f, i) in abuse.flags" :key="i"><b :class="{ del: f.level > 1 }">{{ f.kind }}</b> · {{ f.who }} <small>#{{ f.hash }}</small><br /><span class="meta">{{ f.detail }}</span></li>
          <li v-if="!abuse.flags.length" class="empty">Nichts Auffälliges 🎉</li>
        </ul>

        <h3>🔋 Akku-Protokoll (dieses Gerät)</h3>
        <P1PowerLog />

        <h3>🛑 Kostenbremse & Wartung</h3>
        <p v-if="usage" class="meta">Tagesgrenze: {{ usage.config.dailyCallLimit.toLocaleString('de-DE') }} Aufrufe · Bremse: {{ usage.config.brakeDay ? `aktiv seit ${usage.config.brakeDay}` : 'aus' }} · Wartung: {{ usage.config.maintenance ? 'AN' : 'aus' }}.
          Firebase-Budget bitte zusätzlich in der Google Cloud Console setzen (5 € mit Warnungen).</p>
        <div class="row">
          <input v-model.number="limitInput" type="number" min="1000" step="10000" />
          <button @click="run(() => api.adminConfig({ dailyCallLimit: limitInput }), 'Tagesgrenze gespeichert.').then(loadUsage)">Tagesgrenze setzen</button>
          <button @click="run(() => api.adminConfig({ releaseBrake: true }), 'Bremse gelöst.').then(loadUsage)">Bremse lösen</button>
          <button :class="{ del: !usage?.config.maintenance }" @click="run(() => api.adminConfig({ maintenance: !usage?.config.maintenance }), 'Wartung umgeschaltet.').then(loadUsage)">{{ usage?.config.maintenance ? 'Wartung beenden' : 'Wartung starten' }}</button>
        </div>

        <h3>🎁 Spieler entschädigen</h3>
        <div class="row">
          <input v-model.trim="grant.name" placeholder="Spielername" />
          <input v-model.number="grant.erz" type="number" min="0" placeholder="Erz" />
          <input v-model.number="grant.kristall" type="number" min="0" placeholder="Kristall" />
          <input v-model.number="grant.plasma" type="number" min="0" placeholder="Plasma" />
          <input v-model.number="grant.chronit" type="number" min="0" placeholder="Chronit" />
          <input v-model="grant.reason" placeholder="Grund (wird dem Spieler angezeigt)" />
          <button @click="run(() => api.adminGrant({ ...grant }), 'Geschenk verschickt.')">Schenken</button>
        </div>

        <h3>🌊 Testkonto für Tauchgänge</h3>
        <div class="row">
          <input v-model.trim="testerMail" type="email" placeholder="E-Mail-Adresse des Spielers" />
          <button @click="run(() => api.adminSetTester({ email: testerMail, on: true }), 'Tauchgänge freigeschaltet.')">Freischalten</button>
          <button @click="run(() => api.adminSetTester({ email: testerMail, on: false }), 'Tauchgänge wieder gesperrt.')">Sperren</button>
        </div>
        <h3>🌠 Wipe: Neues Zeitalter</h3>
        <p class="hint">Setzt am 31.12.2026 um 23:59 Uhr alle Spielstände zurück. Vorher wird alles nach Cloud Storage gesichert. Der Schalter ist standardmäßig AUS.</p>
        <div class="row">
          <button :disabled="wipeBusy" @click="loadWipe()">Trockenlauf / Stand laden</button>
          <button v-if="wipe && !wipe.enabled && !wipe.doneAt" @click="setWipe(true)">Wipe aktivieren</button>
          <button v-if="wipe && wipe.enabled && !wipe.doneAt" @click="setWipe(false)">Wipe abschalten</button>
        </div>
        <div v-if="wipe" class="wipebox">
          <p><b>{{ wipe.doneAt ? 'Erledigt ' + wipeAtText(wipe.doneAt) : wipe.enabled ? 'AKTIV' : 'AUS' }}</b> · Zeitpunkt {{ wipeAtText(wipe.at) }}<span v-if="wipe.status"> · Status {{ wipe.status }}</span></p>
          <p v-if="wipe.error" class="err">Letzter Fehler: {{ wipe.error }}</p>
          <p>Sicherung: {{ wipe.backup.path }} ({{ wipe.backup.total }} Dokumente, Bucket {{ wipe.backup.bucket.ok ? 'gefunden' : 'NICHT gefunden' }}<span v-if="wipe.backup.bucket.note"> – {{ wipe.backup.bucket.note }}</span>)</p>
          <p>Zurückgesetzt: {{ wipe.reset.players }} Spieler, {{ wipe.reset.colossi }} Kolosse (Neustart mit Titel „Pionier“)</p>
          <p>Gelöscht ({{ wipe.deleteTotal }} Dokumente): <span v-for="(n, k) in wipe.delete" :key="k">{{ k }} {{ n }} · </span></p>
          <p>Bleibt: {{ wipe.keep.join('; ') }}</p>
          <p>Geschätzte Schreibvorgänge: {{ wipe.estimatedWrites }} (Trockenlauf selbst schreibt nichts)</p>
        </div>
        <h3>📣 Meldung im Ticker</h3>
        <div class="row">
          <input v-model="tickerText" maxlength="160" placeholder="z. B. Heute Abend Wartung ab 22 Uhr" />
          <button @click="run(() => api.adminTicker({ text: tickerText }), 'Meldung veröffentlicht.').then(() => { tickerText = '' })">Senden</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.wipebox { font-size: 12px; line-height: 1.5; border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; margin-top: 6px; }
.wipebox p { margin: 2px 0; }
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 26; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(900px, 100%); max-height: 100%; overflow-y: auto; background: #0a0f24; border: 1px solid #ff8a3a;
  border-radius: 12px; padding: 18px; color: #dfe7ff; font: 13px var(--font); box-sizing: border-box; }
.x { position: absolute; top: 10px; right: 12px; background: none; border: none; color: #dfe7ff; font-size: 22px; cursor: pointer; }
h2 { margin: 0 0 10px; color: #ffb36a; }
h3 { margin: 12px 0 4px; color: #7dffb0; } h3 small { opacity: 0.6; font-weight: 400; }
.tabs { display: flex; gap: 6px; margin-bottom: 10px; flex-wrap: wrap; }
button, select, input { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 6px; padding: 5px 9px; font: inherit; }
button { cursor: pointer; }
.tabs button.on { border-color: #ffb36a; color: #ffb36a; }
.list { list-style: none; padding: 0; margin: 10px 0 0; display: grid; gap: 8px; }
.list li { background: rgba(30,40,80,0.4); border-radius: 8px; padding: 10px; }
.list p { margin: 4px 0; white-space: pre-wrap; }
.meta, .dev { font-size: 11px; opacity: 0.6; }
.devmore { margin-left: 6px; padding: 1px 7px !important; font-size: 10.5px; border-radius: 8px !important; }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
.row input { flex: 1; min-width: 180px; }
.del { border-color: #ff6a6a; color: #ff8a8a; }
.msg { display: flex; gap: 6px; align-items: baseline; padding: 3px 0; border-bottom: 1px solid rgba(120,160,255,0.08); }
.msg .n { color: #9fb4ff; font-weight: 600; } .msg .t { font-size: 10px; opacity: 0.5; }
.msg .txt { flex: 1; word-break: break-word; }
.msg .del { padding: 0 6px; }
.empty { opacity: 0.6; }
.use { width: 100%; border-collapse: collapse; font-size: 12px; margin: 6px 0; }
.use th, .use td { text-align: left; padding: 3px 6px; border-bottom: 1px solid rgba(120,160,255,0.12); }
.use .fn { font-size: 11px; opacity: 0.75; }
.row input[type=number] { width: 90px; flex: 0 0 auto; min-width: 0; }
.err { color: #ff8a8a; } .ok { color: #7dffb0; }
.funnel { display: grid; gap: 6px; margin-top: 8px; }
.fstep { display: grid; grid-template-columns: 230px 1fr 40px 44px; gap: 8px; align-items: center; }
.fbar { height: 10px; border-radius: 5px; background: rgba(120,160,255,0.12); overflow: hidden; }
.fbar i { display: block; height: 100%; background: linear-gradient(90deg, #7fe3ff, #a99bff); }
.fstep b { text-align: right; } .fstep small { opacity: 0.6; }
</style>
