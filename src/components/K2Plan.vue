<script setup lang="ts">
// Paket k2: Planer der Herde. Termine mit Zusage (Ortszeit) und Umfragen. Liest nur das Herdendokument.
import { computed, reactive, ref } from 'vue'
import { CalendarDays, ChartBar, Check, HelpCircle, X, Trash2 } from 'lucide-vue-next'
import { api } from '../firebase'
import { intlLocale, t } from '../i18n'
import { useK2Run } from '../k2run'
import type { Herd } from '../shared/herds'
import {
  K2_EVENT_KINDS, K2_EVENT_NAME, K2_EVENTS_MAX, K2_POLL_HOURS, K2_POLLS_OPEN_MAX, k2Can, k2Of, eventsPrune, pollsPrune, pollOpen, pollTally, rsvpCount,
  type K2EventKind, type K2Rsvp,
} from '../shared/k2herd'
import { splitLeft } from '../shared/r3herd'

const props = defineProps<{ herd: Herd; myId: string; now: number }>()
const { busy, error, run } = useK2Run()

const canEvent = computed(() => k2Can(props.herd, props.myId, 'event'))
const canPoll = computed(() => k2Can(props.herd, props.myId, 'poll'))
const events = computed(() => eventsPrune(k2Of(props.herd).events, props.now))
const polls = computed(() => pollsPrune(k2Of(props.herd).polls, props.now))
const fmtAt = (at: number) => new Date(at).toLocaleString(intlLocale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const inText = (at: number) => {
  const s = splitLeft(at - props.now)
  return at <= props.now ? t('läuft oder ist vorbei') : s.d ? t(`in ${s.d} d ${s.h} h`) : s.h ? t(`in ${s.h} h ${s.m} min`) : t(`in ${s.m} min`)
}
const names = (ids: string[]) => ids.map((u) => props.herd.memberNames[u] ?? '?').join(', ')
function who(e: { rsvp: Record<string, K2Rsvp> }, v: K2Rsvp) {
  return names(Object.entries(e.rsvp ?? {}).filter(([u, x]) => x === v && props.herd.members.includes(u)).map(([u]) => u))
}

// ── Termine ──
const pad = (n: number) => String(n).padStart(2, '0')
function defaultAt() {
  const d = new Date(props.now + 24 * 3_600_000)
  d.setHours(19, 0, 0, 0)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const ev = reactive({ kind: 'rally' as K2EventKind, title: '', at: defaultAt() })
const evAt = computed(() => { const ms = new Date(ev.at).getTime(); return Number.isFinite(ms) ? ms : 0 })
const evProblem = computed(() => !evAt.value ? t('Wähle Datum und Uhrzeit.') : evAt.value < props.now + 5 * 60_000 ? t('Der Termin muss mindestens fünf Minuten in der Zukunft liegen.') : '')
const addEvent = () => run(async () => { await api.k2Event({ op: 'add', kind: ev.kind, title: ev.title, at: evAt.value }); ev.title = ''; ev.at = defaultAt() }, t('Termin eingetragen'))
const rsvp = (id: string, v: K2Rsvp) => run(() => api.k2Event({ op: 'rsvp', id, v }))
const delEvent = (id: string) => run(() => api.k2Event({ op: 'del', id }), t('Termin gelöscht'))
const myRsvp = (e: { rsvp: Record<string, K2Rsvp> }) => e.rsvp?.[props.myId]

// ── Umfragen ──
const poll = reactive({ q: '', opts: ['', '', '', ''] })
const pollOpts = computed(() => poll.opts.map((o) => o.trim()).filter(Boolean))
const pollOk = computed(() => poll.q.trim().length >= 3 && pollOpts.value.length >= 2 && new Set(pollOpts.value.map((o) => o.toLowerCase())).size === pollOpts.value.length)
const openCount = computed(() => polls.value.filter((p) => pollOpen(p, props.now)).length)
const createPoll = () => run(async () => { await api.k2Poll({ op: 'create', q: poll.q, opts: pollOpts.value }); poll.q = ''; poll.opts = ['', '', '', ''] }, t('Umfrage gestartet'))
const vote = (id: string, choice: number) => run(() => api.k2Poll({ op: 'vote', id, choice }))
const closePoll = (id: string) => run(() => api.k2Poll({ op: 'close', id }), t('Umfrage beendet'))
const showForm = ref(false)
const showPollForm = ref(false)
</script>

<template>
  <div class="k2p">
    <h5><CalendarDays :size="14" /> {{ $t('Termine') }} <small>{{ $t('Zeiten in deiner Ortszeit') }}</small></h5>
    <ul v-if="events.length" class="evs">
      <li v-for="e in events" :key="e.id" :class="{ past: e.at <= now }">
        <div class="eh"><strong>{{ e.title }}</strong><span class="kd">{{ $t(K2_EVENT_NAME[e.kind]) }}</span></div>
        <div class="when">{{ fmtAt(e.at) }} · {{ inText(e.at) }} · {{ $t(`von ${e.byName}`) }}</div>
        <div class="rs" role="group" :aria-label="$t('Deine Zusage')">
          <button type="button" :class="{ on: myRsvp(e) === 'y' }" :aria-pressed="myRsvp(e) === 'y'" :disabled="busy" @click="rsvp(e.id, 'y')"><Check :size="13" /> {{ $t('Dabei') }} {{ rsvpCount(e, herd.members).y }}</button>
          <button type="button" :class="{ on: myRsvp(e) === 'm' }" :aria-pressed="myRsvp(e) === 'm'" :disabled="busy" @click="rsvp(e.id, 'm')"><HelpCircle :size="13" /> {{ $t('Vielleicht') }} {{ rsvpCount(e, herd.members).m }}</button>
          <button type="button" :class="{ on: myRsvp(e) === 'n' }" :aria-pressed="myRsvp(e) === 'n'" :disabled="busy" @click="rsvp(e.id, 'n')"><X :size="13" /> {{ $t('Nein') }} {{ rsvpCount(e, herd.members).n }}</button>
          <button v-if="e.by === myId || canEvent" type="button" class="del" :disabled="busy" :aria-label="$t('Termin löschen')" @click="delEvent(e.id)"><Trash2 :size="13" /></button>
        </div>
        <small v-if="who(e, 'y')" class="d">{{ $t('Dabei:') }} {{ who(e, 'y') }}</small>
      </li>
    </ul>
    <p v-else class="d">{{ $t('Noch keine Termine.') }}</p>
    <template v-if="canEvent">
      <button v-if="!showForm" type="button" class="ghost" @click="showForm = true">{{ $t('Termin anlegen') }}</button>
      <form v-else class="frm" @submit.prevent="addEvent">
        <label>{{ $t('Art') }}
          <select v-model="ev.kind"><option v-for="k in K2_EVENT_KINDS" :key="k" :value="k">{{ $t(K2_EVENT_NAME[k]) }}</option></select>
        </label>
        <label>{{ $t('Titel (optional)') }}<input v-model="ev.title" maxlength="40" /></label>
        <label>{{ $t('Datum und Uhrzeit') }}<input v-model="ev.at" type="datetime-local" required /></label>
        <small v-if="evProblem" class="warn">{{ evProblem }}</small>
        <small class="d">{{ $t(`Höchstens ${K2_EVENTS_MAX} Termine. Die Herde bekommt eine Nachricht im Chat.`) }}</small>
        <div class="row"><button :disabled="busy || !!evProblem || events.length >= K2_EVENTS_MAX">{{ $t('Eintragen') }}</button><button type="button" class="ghost" @click="showForm = false">{{ $t('Schließen') }}</button></div>
      </form>
    </template>

    <h5><ChartBar :size="14" /> {{ $t('Umfragen') }} <small>{{ $t(`laufen ${K2_POLL_HOURS} Stunden`) }}</small></h5>
    <ul v-if="polls.length" class="pls">
      <li v-for="p in polls" :key="p.id" :class="{ over: !pollOpen(p, now) }">
        <div class="eh"><strong>{{ p.q }}</strong><span class="kd">{{ pollOpen(p, now) ? $t('läuft') : $t('beendet') }}</span></div>
        <ul class="opts">
          <li v-for="(o, i) in p.opts" :key="i">
            <button type="button" :class="{ on: p.votes?.[myId] === i }" :aria-pressed="p.votes?.[myId] === i" :disabled="busy || !pollOpen(p, now)" @click="vote(p.id, i)">
              <i class="fill" :style="{ width: (pollTally(p, herd.members).reduce((a, b) => a + b, 0) ? (pollTally(p, herd.members)[i] / pollTally(p, herd.members).reduce((a, b) => a + b, 0)) * 100 : 0) + '%' }" />
              <span class="lb">{{ o }}</span><span class="ct">{{ pollTally(p, herd.members)[i] }}</span>
            </button>
          </li>
        </ul>
        <div class="row">
          <small class="d">{{ $t(`von ${p.byName}`) }} · {{ pollOpen(p, now) ? $t(`Ende ${fmtAt(p.until)}`) : $t('Ergebnis') }}</small>
          <button v-if="pollOpen(p, now) && (p.by === myId || canPoll)" type="button" class="ghost" :disabled="busy" @click="closePoll(p.id)">{{ $t('Beenden') }}</button>
        </div>
      </li>
    </ul>
    <p v-else class="d">{{ $t('Noch keine Umfragen.') }}</p>
    <template v-if="canPoll">
      <button v-if="!showPollForm" type="button" class="ghost" @click="showPollForm = true">{{ $t('Umfrage stellen') }}</button>
      <form v-else class="frm" @submit.prevent="createPoll">
        <label>{{ $t('Frage') }}<input v-model="poll.q" maxlength="80" required /></label>
        <label v-for="(_, i) in poll.opts" :key="i">{{ $t(`Antwort ${i + 1}`) }}<input v-model="poll.opts[i]" maxlength="30" :required="i < 2" /></label>
        <small class="d">{{ $t(`Zwei bis vier Antworten. Es laufen höchstens ${K2_POLLS_OPEN_MAX} Umfragen gleichzeitig.`) }}</small>
        <div class="row"><button :disabled="busy || !pollOk || openCount >= K2_POLLS_OPEN_MAX">{{ $t('Starten') }}</button><button type="button" class="ghost" @click="showPollForm = false">{{ $t('Schließen') }}</button></div>
      </form>
    </template>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.k2p h5 { display: flex; align-items: center; gap: 6px; margin: 12px 0 6px; font-family: var(--display); color: var(--cyan); }
.k2p h5 small { color: var(--muted); font: 500 11px var(--font); }
.d { margin: 3px 0 6px; font-size: 12px; color: var(--muted); }
.evs, .pls, .opts { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.evs > li, .pls > li { padding: 9px 11px; border-radius: 14px; background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.65)); border: 1px solid var(--line, rgba(120,160,255,0.18)); display: grid; gap: 5px; }
.past, .over { opacity: 0.65; }
.eh { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.kd { margin-left: auto; font-size: 11px; color: var(--gold); }
.when { font-size: 12px; color: var(--muted); }
.rs { display: flex; flex-wrap: wrap; gap: 6px; }
.rs button, .opts button { display: inline-flex; align-items: center; gap: 5px; min-height: 34px; padding: 4px 10px; border-radius: 999px; font-size: 12px; }
.rs button.on, .opts button.on { border-color: var(--mint); box-shadow: 0 0 12px rgba(125,255,176,0.2); }
.rs .del { margin-left: auto; color: #ff8a8a; }
.opts { gap: 5px; }
.opts button { position: relative; width: 100%; justify-content: space-between; border-radius: 10px; overflow: hidden; text-align: left; }
.opts .fill { position: absolute; inset: 0 auto 0 0; background: rgba(90,140,255,0.22); transition: width 400ms cubic-bezier(.2,.8,.3,1); }
.opts .lb, .opts .ct { position: relative; } .opts .lb { overflow-wrap: anywhere; } .opts .ct { font-variant-numeric: tabular-nums; color: var(--gold); }
.frm { display: grid; gap: 7px; margin-top: 8px; padding: 10px; border-radius: 12px; background: rgba(255,255,255,0.03); }
.frm label { display: grid; gap: 2px; font-size: 11.5px; color: var(--muted); }
.frm input, .frm select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 6px; min-width: 0; font: inherit; }
.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ghost { background: transparent; }
.warn { color: var(--gold); }
.err { color: #ff8a8a; margin: 6px 0 0; }
@media (prefers-reduced-motion: reduce) { .opts .fill { transition: none; } }
</style>
