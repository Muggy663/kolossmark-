<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Report } from '../shared/types'
import { api } from '../firebase'
import { marketLabel } from '../shared/market'
import { fragName } from '../shared/relics'
import { gameNow } from '../clock'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { UNITS, SHIP_KEYS } from '../shared/units'
import { rangeText, FORMATION_INFO, formationOf, FOCUS_INFO, focusOf } from '../shared/p8battle'
import { BUILDINGS } from '../shared/economy'
import { GENES } from '../shared/genome'
import { fmt, fmtClock, stardate } from '../format'
import { summarize } from '../shared/battleSummary'
import { ELITE, type EliteId } from '../shared/elite'
import { t } from '../i18n'
import { shareOrCopy } from '../invite'
import { toast } from '../toast'
import { reportTotals, matchesResult, type ResultFilter, type ResultClass } from '../shared/r2fleet'
import { requestFocus } from '../targetMemory'

const props = defineProps<{ reports: Report[]; myName: string }>()
/** Bei Herdenangriffen zählt der eigene Anteil an der Beute. */
const myLoot = (r: Report) => r.joint?.find((j) => j.name === props.myName)?.loot ?? r.loot
const emit = defineEmits<{ open: [r: Report] }>()

const kind = (r: Report) => r.kind ?? 'battle'
const fill = (s: string, ...v: string[]) => v.reduce((a, x, i) => a.replace('{' + i + '}', () => x), s)
const foeName = (r: Report) => r.targetKind === 'player' ? r.defenderName : t(r.defenderName)
/** Vorlesetext für Hilfstechnik: Ergebnis, Gegner und Verluste in einem Satz. */
function battleLabel(r: Report) {
  if (kind(r) !== 'battle') return undefined
  const l = summarize(r, props.myName)
  const base = fill(t('{0}: {1} gegen {2}. Verluste {3} zu {4}. Öffnen zeigt den Kampf.'), outcome(r).text, t(r.attackerName), foeName(r), fmt(l.me.lost), fmt(l.foe.lost))
  // Zusatz für Bildschirmleser: Neu-Markierung und Stand des Uralten
  const pre = isNew(r) ? t('Neu.') + ' ' : ''
  const post = r.boss?.killed ? ' ' + t('Uralter erlegt.') : r.boss && typeof r.boss.healthAfter === 'number' ? ' ' + fill(t('Urkoloss bei {0} Prozent.'), String(Math.round(r.boss.healthAfter * 100))) : ''
  return pre + base + post
}
async function shareRep(r: Report) {
  const l = summarize(r, props.myName)
  const text = fill(t('Kolossmark-Kampfbericht: {0} gegen {1}, {2}. Verluste: {3} zu {4}.'), t(r.attackerName), foeName(r), outcome(r).text, fmt(l.me.lost), fmt(l.foe.lost))
  const res = await shareOrCopy('Kolossmark', text, 'https://kolossmark.de/')
  if (res === 'copied') toast('Bericht kopiert', 'Jetzt in einen Chat einfügen.', 'success', 3000)
  else if (res === 'failed') toast('Kopieren nicht möglich', 'Dein Browser erlaubt den Zugriff auf die Zwischenablage nicht.', 'warn', 4000)
}
// Löschen (einzeln oder alle); ältere als 48 h ausblenden
const hidden = ref(new Set<string>())
const deleting = ref('')
const confirmAll = ref(false)
const allVisible = computed(() => props.reports.filter((r) => !hidden.value.has(r.id) && r.createdAt > gameNow() - 48 * 3_600_000))
// Filter nach Art und "gelesen" (nur auf diesem Gerät gemerkt)
type Filter = 'all' | 'battle' | 'scout' | 'other'
const filter = ref<Filter>('all')
const groupOf = (r: Report): Filter => { const k = kind(r); return k === 'battle' || k === 'blocked' ? 'battle' : k === 'scout' || k === 'scouted' ? 'scout' : 'other' }
const FILTERS: { key: Filter; label: string }[] = [{ key: 'all', label: 'Alle' }, { key: 'battle', label: 'Kämpfe' }, { key: 'scout', label: 'Spionage' }, { key: 'other', label: 'Sonstiges' }]
const SEEN_KEY = 'km-reports-seen'
const loadSeen = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]) } catch { return new Set() } }
const seen = ref(loadSeen())
const saveSeen = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen.value].slice(-300))) } catch { /* Speicher voll */ } }
const isNew = (r: Report) => !seen.value.has(r.id)
const unreadCount = computed(() => allVisible.value.filter(isNew).length)
function markSeen(ids: string[]) { seen.value = new Set([...seen.value, ...ids]); saveSeen() }
const markAllRead = () => markSeen(allVisible.value.map((r) => r.id))
const countOf = (f: Filter) => f === 'all' ? allVisible.value.length : allVisible.value.filter((r) => groupOf(r) === f).length
// Suche nach Name und „nur ungelesen“ (nur auf diesem Gerät)
const rq = ref('')
const onlyNew = ref(false)
// Ergebnis: Siege, Niederlagen oder Unentschieden (nur Kämpfe)
const resFilter = ref<ResultFilter>('any')
const RES_FILTERS: { key: ResultFilter; label: string }[] = [{ key: 'any', label: 'Jedes Ergebnis' }, { key: 'win', label: 'Siege' }, { key: 'loss', label: 'Niederlagen' }, { key: 'draw', label: 'Unentschieden' }]
const resCls = (r: Report): ResultClass => outcome(r).cls as ResultClass
const resCount = (f: ResultFilter) => f === 'any' ? totals.value.battles : f === 'win' ? totals.value.win : f === 'loss' ? totals.value.loss : totals.value.draw
const visible = computed(() => {
  const q = rq.value.trim().toLowerCase()
  return allVisible.value.filter((r) => (filter.value === 'all' || groupOf(r) === filter.value) && (!onlyNew.value || isNew(r))
    && matchesResult(resFilter.value, kind(r) === 'battle' ? resCls(r) : null)
    && (!q || [r.attackerName, r.defenderName, r.text ?? ''].some((x) => (x ?? '').toLowerCase().includes(q))))
})
// Bilanz der Kämpfe in den letzten 48 h: Siege, Beute (nur aus eigenen Angriffen) und Verluste beider Seiten
const lootSum = (r: Report) => { const l = myLoot(r); return l.erz + l.kristall + l.plasma }
const battleInfo = computed(() => allVisible.value.filter((r) => kind(r) === 'battle').map((r) => {
  const l = summarize(r, props.myName)
  return { r, mineLoot: l.iAttacked && l.known && !r.pirates, l }
}))
const totals = computed(() => reportTotals(battleInfo.value.map((b) => ({ cls: resCls(b.r), loot: b.mineLoot ? lootSum(b.r) : 0, lost: b.l.me.lost, foeLost: b.l.foe.lost }))))
/** Beute, die Piraten oder Angreifer dir abgenommen haben. */
const robbed = computed(() => battleInfo.value.reduce((a, b) => a + (!b.mineLoot && b.l.known ? lootSum(b.r) : 0), 0))
const canAgain = (r: Report) => kind(r) === 'battle' && !!r.target && !r.pirates && r.targetKind !== 'fleet' && r.targetKind !== 'void' && summarize(r, props.myName).iAttacked && summarize(r, props.myName).known
/** Ziel auf der Sternenkarte anfliegen und auswählen. */
function again(r: Report) {
  if (!r.target) return
  requestFocus(r.target)
  toast(t('Ziel auf der Karte gewählt'), t('Wähle dort die Schiffe und starte den Angriff.'), 'info', 3500)
}
function openReport(r: Report) {
  markSeen([r.id])
  if (kind(r) === 'battle') emit('open', r)
}
async function del(r: Report) {
  deleting.value = r.id
  try { await api.deleteReports({ id: r.id }); hidden.value = new Set([...hidden.value, r.id]) } catch { /* bleibt sichtbar */ } finally { deleting.value = '' }
}
async function delAll() {
  if (!confirmAll.value) { confirmAll.value = true; setTimeout(() => { confirmAll.value = false }, 3000); return }
  deleting.value = 'all'; confirmAll.value = false
  try { await api.deleteReports({ all: true }); hidden.value = new Set([...hidden.value, ...props.reports.map((r) => r.id)]) } catch { /* nichts */ } finally { deleting.value = '' }
}
function outcome(r: Report) {
  const iAttacked = r.attackerName === props.myName
  if (r.battle.winner === 'draw') return { text: t('Unentschieden'), cls: 'draw' }
  const won = (r.battle.winner === 'attacker') === iAttacked
  return won ? { text: t('Sieg'), cls: 'win' } : { text: t('Niederlage'), cls: 'loss' }
}
/** Kurzfassung der Verluste beider Seiten für die Liste. */
function lossLine(r: Report) {
  const s = summarize(r, props.myName)
  return { me: s.me, foe: s.foe, known: s.known }
}
const goodsText = (g?: Report['goods']) => GOOD_KEYS.filter((k) => g?.[k]).map((k) => `${GOODS[k].icon} ${g![k]} ${t(GOODS[k].name)}`).join(' · ')
/** `ranges` (p8): bei ungenauem Spähbericht gerundete Spannen statt exakter Zahlen („ca. 120–160“). */
const armyText = (a?: Record<string, number | undefined>, ranges?: Record<string, [number, number]>) =>
  Object.entries(a ?? {}).filter(([, n]) => n).map(([k, n]) => `${ranges?.[k] ? rangeText(ranges[k]) : fmt(n!)}× ${t(UNITS[k as keyof typeof UNITS].name)}`).join(', ') || t('keine')
const unitName = (k: string) => UNITS[k as keyof typeof UNITS]?.name ?? k
const formName = (f?: string) => t(FORMATION_INFO[formationOf(f)].name)
const focusName = (f?: string) => t(FOCUS_INFO[focusOf(f)].name)
const shipsDiff = (r: Report) => {
  const o = r.outcome
  if (o?.kind === 'ships') return Object.entries(o.ships).map(([k, n]) => `+${n} ${t(UNITS[k as keyof typeof UNITS].name)}`).join(', ')
  return ''
}
const keyName = (k?: string) => k ? marketLabel(k) : ''
const levelText = ['abgefangen', 'grob', 'gut', 'vollständig']
const levelHint = ['', 'Nur Rohstoffe sichtbar. Die Abwehr siehst du ab 3 Drohnen mehr, als das Ziel daheim hat.',
  'Rohstoffe und Abwehr sichtbar. Gebäude und Gene siehst du ab doppelt so vielen Drohnen wie das Ziel plus 6.']
</script>

<template>
  <div>
    <div v-if="allVisible.length" class="rtools"><span>{{ $t(`📓 Logbuch · Sternzeit ${stardate(Date.now())}. Berichte werden nach 48 h automatisch gelöscht.`) }}</span><button class="delall" :disabled="!!deleting" @click="delAll">{{ confirmAll ? $t('Wirklich alle löschen?') : $t('Alle löschen') }}</button></div>
    <div v-if="allVisible.length" class="rfilter" role="group" :aria-label="$t('Berichte filtern')">
      <button v-for="f in FILTERS" :key="f.key" :class="{ on: filter === f.key }" :aria-pressed="filter === f.key" @click="filter = f.key">{{ $t(f.label) }} <small>{{ countOf(f.key) }}</small></button>
      <button v-if="unreadCount" class="readall" @click="markAllRead">{{ $t(`Alle als gelesen markieren (${unreadCount})`) }}</button>
    </div>
    <div v-if="allVisible.length > 3" class="rsearch">
      <input v-model="rq" type="search" :placeholder="$t('Name suchen …')" :aria-label="$t('Berichte nach Name durchsuchen')" autocomplete="off" spellcheck="false" />
      <label><input v-model="onlyNew" type="checkbox" /> {{ $t('Nur ungelesene') }}</label>
    </div>
    <div v-if="totals.battles" class="rfilter res" role="group" :aria-label="$t('Nach Ergebnis filtern')">
      <button v-for="x in RES_FILTERS" v-show="x.key === 'any' || resCount(x.key) > 0" :key="x.key" :class="{ on: resFilter === x.key }" :aria-pressed="resFilter === x.key" @click="resFilter = x.key">{{ $t(x.label) }} <small>{{ resCount(x.key) }}</small></button>
    </div>
    <div v-if="totals.battles" class="rsum" role="status">
      <span>{{ $t(`${totals.battles} Kämpfe in 48 h`) }}: <b class="win">{{ $t(`${totals.win} Siege`) }}</b> · <b class="loss">{{ $t(`${totals.loss} Niederlagen`) }}</b><template v-if="totals.draw"> · {{ $t(`${totals.draw} unentschieden`) }}</template></span>
      <span v-if="totals.loot > 0" class="loot">{{ $t(`Beute +${fmt(totals.loot)}`) }}</span>
      <span v-if="robbed > 0" class="lostc">{{ $t(`Dir geraubt: ${fmt(robbed)}`) }}</span>
      <span>{{ $t(`Verluste: ${fmt(totals.lost)} eigene, ${fmt(totals.foeLost)} gegnerische Einheiten`) }}</span>
    </div>
    <p v-if="!allVisible.length" class="empty">{{ $t('Noch keine Berichte. Sie entstehen nach Kämpfen, Spionageflügen und Expeditionen.') }}</p>
    <p v-else-if="!visible.length" class="empty">{{ $t('In dieser Gruppe gibt es keine Berichte.') }}</p>
    <ul class="rlist">
      <li v-for="r in visible" :key="r.id" :class="[kind(r), { unread: isNew(r) }]" :tabindex="kind(r) === 'battle' ? 0 : undefined" :role="kind(r) === 'battle' ? 'button' : undefined" :aria-label="battleLabel(r)" @click="openReport(r)" @keydown.enter.self="openReport(r)" @keydown.space.self.prevent="openReport(r)">
        <button v-if="kind(r) === 'battle'" class="shr" :title="$t('Bericht teilen')" :aria-label="$t('Bericht teilen')" @click.stop="shareRep(r)">⇪</button>
        <button class="del" :title="$t('Bericht löschen')" :aria-label="$t('Bericht löschen')" :disabled="deleting === r.id" @click.stop="del(r)">✕</button>
        <!-- Kampf -->
        <template v-if="kind(r) === 'battle'">
          <div class="head">
            <span :class="['res', outcome(r).cls]">{{ r.pirates ? '☠ ' : '⚔ ' }}{{ outcome(r).text }}</span>
            <span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span>
          </div>
          <div>{{ $t(r.attackerName) }} → {{ (r.targetKind === 'player' ? r.defenderName : $t(r.defenderName)) }}</div>
          <div class="lossline">
            <span>{{ lossLine(r).known ? $t('Du') : $t(r.attackerName) }}: <b class="lostc">−{{ fmt(lossLine(r).me.lost) }}</b> {{ $t(`von ${fmt(lossLine(r).me.before)}`) }}</span>
            <span>{{ lossLine(r).known ? $t('Gegner') : (r.targetKind === 'player' ? r.defenderName : $t(r.defenderName)) }}: <b class="lostc">−{{ fmt(lossLine(r).foe.lost) }}</b> {{ $t(`von ${fmt(lossLine(r).foe.before)}`) }}</span>
          </div>
          <div v-if="r.joint" class="joint">{{ $t(`⚔ Herdenangriff mit ${r.joint.map((j) => j.name).join(', ')}`) }}</div>
          <div v-if="myLoot(r).erz + myLoot(r).kristall + myLoot(r).plasma > 0" class="loot">
            {{ r.pirates ? $t('Geraubt') : r.joint ? $t('Dein Beuteanteil') : $t('Beute') }} {{ fmt(myLoot(r).erz) }} / {{ fmt(myLoot(r).kristall) }} / {{ fmt(myLoot(r).plasma) }}
          </div>
          <div v-if="goodsText(r.goods)" class="goods">{{ goodsText(r.goods) }}</div>
          <div v-if="r.firstClear" class="fclear">{{ r.firstClear.perlen
            ? $t(`🏆 Erster Sieg über Stufe ${r.firstClear.level}! Prämie: ⧗ ${r.firstClear.chronit} · ✴ ${r.firstClear.splitter} · ◉ ${r.firstClear.perlen}`)
            : $t(`🏆 Erster Sieg über Stufe ${r.firstClear.level}! Prämie: ⧗ ${r.firstClear.chronit} · ✴ ${r.firstClear.splitter}`) }}</div>
      <div v-if="r.wild && r.wild.repeat > 0" class="wnote">{{ $t(`⚠ Stufe ${r.wild.level}: Wal war nach dem letzten Angriff heute stärker.`) }}</div>
      <div v-if="r.wild?.soft" class="wnote">{{ $t('Tageslimit erreicht: nur halbe Beute.') }}</div>
          <div v-if="r.wild?.elite" class="wnote elite">{{ $t(`★ Elite-Wal (${ELITE[r.wild.elite as EliteId]?.name ?? r.wild.elite}): Mehrfache Beute und 30 % Chance auf ein Relikt-Fragment.`) }}</div>
      <div v-if="r.boss?.swarm" class="boss">{{ $t(`☠ Welle ${r.boss.wave} des Mutterschiffs besiegt · +${r.boss.chronit} ⧗ Chronit · die nächste Welle ist stärker`) }}</div>
          <div v-else-if="r.boss?.weekly" class="boss">{{ r.boss.saved
            ? $t(`🐋 Wochenwal: ${r.boss.points ?? 0} Punkte · ${r.boss.saved} Schiffe von der Strömung heimgetragen`)
            : $t(`🐋 Wochenwal: ${r.boss.points ?? 0} Punkte`) }}</div>
          <div v-else-if="r.boss" class="boss">
            <template v-if="r.boss.killed">{{ $t(`🔥 URALTER ERLEGT! Dein Anteil: ${((r.boss.share ?? 0) * 100).toFixed(1)} %`) }}</template>
            <template v-else>{{ $t(`🔥 ${fmt(r.boss.damage)} Schaden · Urkoloss bei ${(r.boss.healthAfter * 100).toFixed(1)} %`) }}</template>
          </div>
          <div v-if="r.boss && r.boss.phase && !r.boss.swarm && !r.boss.weekly" class="heal">{{ $t(`Phase ${r.boss.phase}: ${r.boss.phaseName ?? ''}`) }}<template v-if="r.boss.weak"> · {{ $t(`Schwäche der Woche: ${unitName(r.boss.weak)}`) }}</template></div>
          <div v-if="r.formation || r.defFormation" class="heal">{{ $t(`Formation: ${r.formation ? formName(r.formation) : '–'}`) }}<template v-if="r.defFormation"> · {{ $t(`Verteidiger: ${formName(r.defFormation)}`) }}</template></div>
          <div v-if="r.focus || r.defFocus" class="heal">{{ $t(`Zielwahl: ${r.focus ? focusName(r.focus) : '–'}`) }}<template v-if="r.defFocus"> · {{ $t(`Verteidiger-Zielwahl: ${focusName(r.defFocus)}`) }}</template></div>
          <div v-if="r.fragment" class="frag">{{ $t(`🧩 Relikt-Fragment gefunden: ${fragName(r.fragment)}`) }}</div>
          <div v-if="r.song === 'wirr'" class="heal">{{ $t('🌀 Lied der Verwirrung: Die Angreifer kämpften mit 15 % weniger Angriffskraft.') }}</div>
          <div v-if="r.song === 'lock'" class="heal">{{ $t('🎶 Lied der Lockung: 25 % mehr Beute.') }}</div>
          <div v-if="r.repaired" class="heal">{{ $t(`🩹 Heilnest repariert: ${armyText(r.repaired)}`) }}</div>
          <div class="play">{{ $t('▶ Kampf ansehen') }}
            <button v-if="canAgain(r)" type="button" class="again" :title="$t('Das Ziel auf der Karte anfliegen und neu angreifen')" @click.stop="again(r)">{{ $t('⚔ Nochmal angreifen') }}</button></div>
        </template>

        <!-- Spionage -->
        <template v-else-if="kind(r) === 'scout'">
          <div class="head"><span class="res scout">{{ $t('🛰 Spionage') }} · {{ $t(levelText[r.intel?.level ?? 0]) }}</span><span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.targetKind === 'player' ? r.defenderName : $t(r.defenderName) }} <small>{{ $t(`(${r.scouts} Drohnen)`) }}</small></div>
          <template v-if="r.intel && r.intel.level > 0">
            <div v-if="r.intel.res" class="row">{{ $t(`💰 ${fmt(r.intel.res.erz)} Erz · ${fmt(r.intel.res.kristall)} Kristall · ${fmt(r.intel.res.plasma)} Plasma`) }}</div>
            <div v-if="r.intel.loot" class="row" :title="$t('Nach Tresorkammer und Deflektorgitter, ein Sieg nimmt höchstens die Hälfte des Ungeschützten')">{{ $t(`Plünderbar höchstens: ${fmt(r.intel.loot.erz)} Erz · ${fmt(r.intel.loot.kristall)} Kristall · ${fmt(r.intel.loot.plasma)} Plasma`) }}</div>
            <div v-if="goodsText(r.intel.goods)" class="row">{{ goodsText(r.intel.goods) }}</div>
            <div v-if="r.intel.army" class="row">🛡 {{ armyText(r.intel.army, r.intel.armyRange) }}</div>
            <div v-if="r.intel.army && r.intel.fuzz" class="row">{{ $t('Ungefähre Zahlen: Mit mehr Späherdrohnen wird der Bericht genauer.') }}</div>
            <div v-if="r.intel.buildings" class="row">🏗 {{ Object.entries(r.intel.buildings).filter(([, l]) => l).map(([k, l]) => `${$t(BUILDINGS[k as keyof typeof BUILDINGS]?.name ?? k)} ${l}`).join(', ') }}</div>
            <div v-if="r.intel.genes" class="row">🧬 {{ Object.entries(r.intel.genes).filter(([, l]) => l).map(([k, l]) => `${$t(GENES[k as keyof typeof GENES]?.name ?? k)} ${l}`).join(', ') || $t('keine Gene') }}</div>
            <div v-if="r.intel.winChance != null" class="chance" v-html="$tr(`Siegchance mit deiner Flotte daheim: <strong>${Math.round(r.intel.winChance * 100)} %</strong>`)" />
            <div v-if="(r.intel.level ?? 0) < 3" class="hintsm">{{ $t(levelHint[r.intel.level]) }}</div>
            <div class="back">{{ $t('✦ Die Drohnen haben ihre Daten gesendet und sind danach vergangen (Einwegsonden).') }}</div>
          </template>
          <div v-else class="lossx">{{ $t(`Abgefangen: Das Ziel hat mindestens doppelt so viele Späherdrohnen oder liegt im Tarnnebel. Deine ${r.scouts} Drohnen sind verloren. Schicke beim nächsten Mal mehr.`) }}</div>
          <div v-if="r.target && r.targetKind !== 'fleet' && r.targetKind !== 'void'" class="play"><button type="button" class="again" :title="$t('Das Ziel auf der Karte anfliegen')" @click.stop="again(r)">{{ $t('⚔ Ziel auf der Karte') }}</button></div>
        </template>

        <!-- Ausspioniert worden -->
        <template v-else-if="kind(r) === 'scouted'">
          <div class="head"><span class="res warnx">{{ $t('👁 Spionage entdeckt') }}</span><span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.caught ? $t(`${r.attackerName} hat ${r.scouts} Drohnen geschickt – abgefangen!`) : $t(`${r.attackerName} hat ${r.scouts} Drohnen geschickt.`) }}</div>
          <div class="hintsm">{{ $t('Eigene Späherdrohnen daheim stören fremde Spionage.') }}</div>
        </template>

        <!-- Marktverkauf -->
        <template v-else-if="kind(r) === 'harvest'">
          <div class="head"><span class="res mkt">{{ $t('♻ Eingesammelt') }}</span><span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ (r.targetKind === 'player' ? r.defenderName : $t(r.defenderName)) }}</div>
          <div class="loot">{{ fmt(r.loot.erz) }} / {{ fmt(r.loot.kristall) }} / {{ fmt(r.loot.plasma) }}</div>
          <div v-if="goodsText(r.goods)" class="goods">{{ goodsText(r.goods) }}</div>
        </template>
        <template v-else-if="kind(r) === 'market'">
          <div class="head"><span class="res mkt">⚖ {{ r.text ? $t('Spielermarkt') : $t('Verkauft auf dem Markt') }}</span><span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span></div>
          <div v-if="r.text">{{ $t(r.text) }}</div>
          <template v-else>
          <div>{{ $t(`${r.attackerName} hat dein Angebot angenommen: ${fmt(r.give?.amount ?? 0)} ${keyName(r.give?.key)} gegen ${fmt(r.want?.amount ?? 0)} ${keyName(r.want?.key)}.`) }}</div>
          <div class="loot">{{ $t(`Gutgeschrieben: ${fmt(r.got ?? 0)} ${keyName(r.want?.key)} (nach 5 % Gebühr)`) }}</div>
          </template>
        </template>
        <template v-else-if="kind(r) === 'blocked'">
          <div class="head"><span class="res warnx">{{ $t('⛔ Angriff abgebrochen') }}</span><span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ (r.targetKind === 'player' ? r.defenderName : $t(r.defenderName)) }}: {{ $t(r.text ?? '') }}</div>
        </template>
        <!-- Expedition -->
        <template v-else>
          <div class="head"><span class="res exp">{{ $t(`🌌 Expedition (${r.hours} h)`) }}</span><span class="time" :title="$t(`Sternzeit ${stardate(r.createdAt)}`)">{{ fmtClock(r.createdAt) }}</span></div>
          <div class="story">{{ $t(r.text ?? '') }}</div>
          <div v-if="r.outcome?.kind === 'res'" class="loot">{{ $t(`+${fmt(r.outcome.res.erz)} Erz · +${fmt(r.outcome.res.kristall)} Kristall · +${fmt(r.outcome.res.plasma)} Plasma`) }}</div>
          <div v-if="r.outcome?.kind === 'goods'" class="goods">{{ goodsText(r.outcome.goods) }}</div>
          <div v-if="shipsDiff(r)" class="loot">{{ shipsDiff(r) }}</div>
          <div v-if="r.fragment" class="frag">{{ $t(`🧩 Relikt-Fragment gefunden: ${fragName(r.fragment)}`) }}</div>
          <div v-if="r.outcome?.kind === 'pirates'" class="lossx">{{ $t(`Verluste: ${Math.round(r.outcome.lostShare * 100)} % der Flotte`) }}</div>
        </template>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.empty { opacity: 0.6; }
.rsearch { display: flex; gap: 10px; align-items: center; margin-bottom: 6px; font-size: 11.5px; color: var(--muted); }
.rsearch input[type=search] { flex: 1; min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 999px; padding: 4px 10px; font-size: 12px; }
.rsearch label { display: inline-flex; gap: 4px; align-items: center; white-space: nowrap; }
.rsum { display: flex; flex-wrap: wrap; gap: 3px 14px; margin: 0 0 8px; padding: 6px 10px; border-radius: 10px; font-size: 11.5px; color: var(--muted); background: rgba(120,160,255,0.07); border: 1px solid rgba(120,160,255,0.16); }
.rsum b.win { color: #7dffb0; } .rsum b.loss { color: #ff8a8a; }
.rfilter.res button.on { border-color: var(--gold); color: var(--gold); }
.again { margin-left: 8px; padding: 3px 10px !important; border-radius: 999px !important; font-size: 11.5px; color: #ffd0a0 !important; border-color: rgba(255,179,106,0.5) !important; min-height: 30px; }
@media (pointer: coarse), (max-width: 760px) {
  .del, .shr { min-width: 40px; min-height: 40px; font-size: 14px; top: 2px; }
  .del { right: 2px; } .shr { right: 44px; }
  .rlist li.battle { padding-right: 92px !important; }
  .rfilter button, .again, .delall, .rsearch input[type=search] { min-height: 40px; }
}
.rfilter { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; }
.rfilter button { padding: 3px 10px; border-radius: 999px; font-size: 11.5px; }
.rfilter button.on { border-color: var(--cyan); color: var(--cyan); }
.rfilter small { opacity: 0.7; margin-left: 2px; }
.rfilter .readall { margin-left: auto; color: var(--mint); border-color: rgba(125,255,176,0.4); }
.rlist li.unread::before { content: ''; position: absolute; left: -2px; top: 10px; width: 7px; height: 7px; border-radius: 50%; background: var(--cyan); box-shadow: 0 0 8px var(--cyan); }
@media (max-height: 520px) { .rfilter { position: sticky; top: 0; z-index: 1; background: rgba(8,11,28,0.9); padding: 3px 0; } }
.rlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.rtools { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); margin-bottom: 6px; }
.delall { border-radius: 9px; padding: 4px 9px; font-size: 11.5px; color: #ffb0b0; border-color: rgba(255,106,106,0.45); }
.del { position: absolute; top: 6px; right: 6px; padding: 1px 6px !important; font-size: 11px; border-radius: 7px; opacity: 0.55; background: transparent; border-color: rgba(255,255,255,0.15); }
.shr { position: absolute; top: 6px; right: 34px; padding: 1px 6px !important; font-size: 11px; border-radius: 7px; opacity: 0.55; background: transparent; border-color: rgba(255,255,255,0.15); }
.shr:hover { opacity: 1; color: #9fb4ff; }
.rlist li.battle { padding-right: 56px !important; }
.del:hover { opacity: 1; color: #ffb0b0; }
.rlist li { position: relative; padding-right: 28px !important; }
.rlist li { background: rgba(30,40,80,0.45); border-radius: 8px; padding: 8px; font-size: 12.5px; border-left: 3px solid #3a4a8a; }
.rlist li.battle { cursor: pointer; border-left-color: #ffb36a; }
.rlist li.battle:hover { background: rgba(50,65,120,0.6); }
.rlist li.scout { border-left-color: #7fe3ff; }
.rlist li.scouted { border-left-color: #ff8a8a; }
.rlist li.expedition { border-left-color: #c9b6ff; background: linear-gradient(135deg, rgba(60,40,120,0.4), rgba(30,40,80,0.45)); }
.head { display: flex; justify-content: space-between; margin-bottom: 2px; }
.res { font-weight: 700; }
.win { color: #7dffb0; } .loss { color: #ff6a6a; } .draw { color: #ffd76a; }
.mkt { color: #ffe39a; }
.frag { color: #ffd76a; font-size: 12px; margin-top: 2px; }
.scout { color: #7fe3ff; } .warnx { color: #ff8a8a; } .exp { color: #c9b6ff; }
.time { opacity: 0.6; font-size: 11px; }
.loot { color: #7dffb0; }
.fclear { color: #ffd76a; font-weight: 600; }
.wnote { color: #ffb38a; font-size: 12px; }
.goods { color: #e0d4ff; }
.row { opacity: 0.9; margin-top: 2px; }
.chance { margin-top: 3px; color: #ffd76a; }
.story { font-style: italic; opacity: 0.9; }
.lossx { color: #ff8a8a; }
.hintsm { font-size: 11px; opacity: 0.6; margin-top: 2px; }
.back { font-size: 11px; color: #7dffb0; opacity: 0.8; margin-top: 2px; }
.play { font-size: 12px; color: #9fb4ff; margin-top: 3px; }
.boss { color: #ffb36a; margin-top: 2px; }
.heal { color: #7dffb0; font-size: 12px; margin-top: 2px; }
small { opacity: 0.6; }
.lossline { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; margin-top: 2px; color: rgba(220,230,255,0.85); }
.lostc { color: #ff8a8a; }
</style>
