<script setup lang="ts">
// Spielermarkt: Festpreis und Auktionen mit Sofortkauf – Rohstoffe, Sondergüter und Relikt-Fragmente.
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { api, auth, db, errMsg, failMsg } from '../firebase'
import { GOOD_KEYS, TRADE_KEYS, type GoodKey } from '../shared/frontier'
import type { PlayerState, ResourceKey } from '../shared/economy'
import {
  MARKET_FEE, MARKET_MAX_OPEN, AUCTION_HOURS, offerRatio, offerValid, nextMinBid, marketLabel,
  MARKET_RATIO_MIN, MARKET_RATIO_MAX, MARKET_NEWBIE_MS, MARKET_NEWBIE_MIN, MARKET_NEWBIE_MAX, marketUnitPrice, suggestWantAmount, suggestGiveAmount, type MarketOffer,
} from '../shared/market'
import { RELIC_KEYS, RELIC_PIECES, fragKey, parseFrag } from '../shared/relics'
import { fmt, fmtDur } from '../format'
import { toast } from '../toast'
import { sfx } from '../sound'
import { Store, Gavel } from 'lucide-vue-next'
import { t } from '../i18n'

const props = defineProps<{ live: PlayerState; now: number }>()
const me = computed(() => auth.currentUser?.uid ?? '')
const have = (k: string) => parseFrag(k) ? props.live.fragments?.[k] ?? 0
  : GOOD_KEYS.includes(k as GoodKey) ? props.live.goods[k as GoodKey] : props.live.res[k as ResourceKey]
const ALL_FRAGS = RELIC_KEYS.flatMap((r) => Array.from({ length: RELIC_PIECES }, (_, i) => fragKey(r, i + 1)))
const ownedFrags = computed(() => ALL_FRAGS.filter((k) => have(k) > 0))

const offers = ref<MarketOffer[]>([])
const unsub = onSnapshot(query(collection(db, 'market'), orderBy('createdAt', 'desc'), limit(80)),
  (s) => { offers.value = s.docs.map((d) => ({ ...(d.data() as Omit<MarketOffer, 'id'>), id: d.id })) }, () => {})
onBeforeUnmount(() => unsub())
const filter = ref<'alle' | 'fragmente' | 'auktionen'>('alle')
const open = computed(() => offers.value.filter((o) => o.expiresAt > props.now))
const mine = computed(() => offers.value.filter((o) => o.seller === me.value))
const sortBy = ref<'neu' | 'ende' | 'preis'>('neu')
const others = computed(() => {
  const l = open.value.filter((o) => o.seller !== me.value)
    .filter((o) => filter.value === 'alle' || (filter.value === 'fragmente' ? !!parseFrag(o.give.key) : !!o.auction))
  if (sortBy.value === 'ende') return [...l].sort((a, b) => a.expiresAt - b.expiresAt)
  if (sortBy.value === 'preis') return [...l].sort((a, b) => offerRatio(a.give, a.want) - offerRatio(b.give, b.want))
  return l
})
/** Preis im Verhältnis zum üblichen Wert, in Prozent (niedrig = günstig für den Käufer). */
const pricePct = (o: MarketOffer) => Math.round(offerRatio(o.give, o.want) * 100)
const priceClass = (o: MarketOffer) => (pricePct(o) <= 95 ? 'cheap' : pricePct(o) >= 110 ? 'dear' : '')
const missingFor = (o: MarketOffer) => Math.max(0, o.want.amount - (have(o.want.key) + (o.auction?.bid?.uid === me.value ? o.auction.bid.amount : 0)))

// Neues Angebot
const give = ref<string>('erz')
const want = ref<string>('kristall')
const giveN = ref(5000)
const wantN = ref(3000)
const isAuction = ref(false)
const minBid = ref(2000)
const hours = ref(24)
const ratio = computed(() => offerRatio({ key: give.value as never, amount: giveN.value || 0 }, { key: want.value as never, amount: wantN.value || 0 }))
const valid = computed(() => giveN.value > 0 && inRange.value && wantN.value > 0 && offerValid({ key: give.value as never, amount: giveN.value }, { key: want.value as never, amount: wantN.value })
  && (!isAuction.value || (minBid.value >= 1 && minBid.value < wantN.value)))
// Preishilfe: Vorschlag aus offenen Angeboten desselben Paars, sonst nach Grundwert
const priceInfo = computed(() => marketUnitPrice(give.value, want.value, open.value))
const hint = computed(() => priceInfo.value.basis === 'angebote' ? t(`nach ${priceInfo.value.n} offenen Angeboten`) : t('nach dem üblichen Wert'))
function fairWant() { if (giveN.value > 0) wantN.value = suggestWantAmount(give.value, Math.floor(giveN.value), want.value, open.value) }
function fairGive() { if (wantN.value > 0) giveN.value = suggestGiveAmount(give.value, want.value, Math.floor(wantN.value), open.value) }
const bids = reactive<Record<string, number>>({})
const busy = ref(false)
const error = ref('')

async function run(f: () => Promise<unknown>, ok: string) {
  busy.value = true; error.value = ''
  try { await f(); toast('⚖ Spielermarkt', ok, 'success', 3000); sfx('trade') } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const create = () => run(() => api.createOffer({
  give: { key: give.value, amount: Math.floor(giveN.value) }, want: { key: want.value, amount: Math.floor(wantN.value) },
  auction: isAuction.value ? { minBid: Math.floor(minBid.value), hours: hours.value } : null,
}), isAuction.value ? 'Auktion gestartet!' : 'Angebot eingestellt. Die Ware liegt bis dahin bei den Nomaden.')
// Teure Käufe (Preis ab 110 % des üblichen Werts oder mehr als die Hälfte deines Bestands) erst nach zweitem Tipp
const armedBuy = ref('')
let armTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (armTimer) clearTimeout(armTimer) })
const needsConfirm = (o: MarketOffer) => pricePct(o) >= 110 || o.want.amount * 2 > have(o.want.key)
function askBuy(o: MarketOffer) {
  if (needsConfirm(o) && armedBuy.value !== o.id) {
    armedBuy.value = o.id
    if (armTimer) clearTimeout(armTimer)
    armTimer = setTimeout(() => { armedBuy.value = '' }, 6000)
    return
  }
  armedBuy.value = ''
  void buy(o)
}
const isNewbie = computed(() => { const j = (props.live as { joinedAt?: number }).joinedAt; return typeof j === 'number' && props.now - j < MARKET_NEWBIE_MS })
const rangeMin = computed(() => Math.round((isNewbie.value ? MARKET_NEWBIE_MIN : MARKET_RATIO_MIN) * 100))
const rangeMax = computed(() => Math.round((isNewbie.value ? MARKET_NEWBIE_MAX : MARKET_RATIO_MAX) * 100))
const inRange = computed(() => { const p = Math.round(ratio.value * 100); return p >= rangeMin.value && p <= rangeMax.value })
const netGet = computed(() => Math.floor(Math.max(0, wantN.value || 0) * (1 - MARKET_FEE)))
const buy = (o: MarketOffer) => run(() => api.acceptOffer({ id: o.id }), `Gekauft: ${fmt(o.give.amount)} ${marketLabel(o.give.key)}`)
const bid = (o: MarketOffer) => run(() => api.bidOffer({ id: o.id, amount: Math.floor(bids[o.id] || nextMinBid(o)) }), 'Gebot abgegeben – du bist Höchstbietender.')
const cancel = (o: MarketOffer) => run(() => api.cancelOffer({ id: o.id }), 'Angebot zurückgezogen, Ware ist wieder bei dir.')
</script>

<template>
  <div class="market">
    <h4><Store :size="15" /> {{ $t('Spielermarkt') }}</h4>
    <p class="lead" v-html="$tr(`Handle direkt mit anderen Kommandanten – zum Festpreis oder als <b>Auktion mit Sofortkauf</b>. Deine Ware liegt treuhänderisch bei den Nomaden. Der Verkäufer zahlt ${MARKET_FEE * 100} % Gebühr. Am Ende rechnen die Nomaden automatisch ab. Besonders gefragt: 🧩 <b>Relikt-Fragmente</b>.`)" />

    <div class="seg">
      <button :class="{ on: filter === 'alle' }" :aria-pressed="filter === 'alle'" @click="filter = 'alle'">{{ $t('Alle') }}</button>
      <button :class="{ on: filter === 'fragmente' }" :aria-pressed="filter === 'fragmente'" @click="filter = 'fragmente'">{{ $t('🧩 Fragmente') }}</button>
      <button :class="{ on: filter === 'auktionen' }" :aria-pressed="filter === 'auktionen'" @click="filter = 'auktionen'"><Gavel :size="13" /> {{ $t('Auktionen') }}</button>
    </div>
    <label class="sortrow">{{ $t('Sortieren') }}
      <select v-model="sortBy"><option value="neu">{{ $t('Neueste zuerst') }}</option><option value="ende">{{ $t('Endet bald') }}</option><option value="preis">{{ $t('Günstigster Preis') }}</option></select></label>
    <ul class="olist">
      <li v-if="!others.length" class="empty">{{ $t('Gerade keine passenden Angebote. Stell doch selbst eins ein!') }}</li>
      <li v-for="o in others" :key="o.id" :class="{ auc: o.auction }">
        <div class="row1"><span class="give">{{ fmt(o.give.amount) }}× {{ $t(marketLabel(o.give.key)) }}</span></div>
        <div class="row2"><span>{{ $t(`von ${o.sellerName} · noch ${fmtDur(o.expiresAt - now)}`) }}</span></div>
        <div v-if="o.auction" class="bidrow">
          <span>{{ o.auction.bid ? (o.auction.bid.uid === me ? $t(`Höchstgebot ${fmt(o.auction.bid.amount)} von dir`) : $t(`Höchstgebot ${fmt(o.auction.bid.amount)} von ${o.auction.bid.name}`)) : $t(`Mindestgebot ${fmt(o.auction.minBid)}`) }} {{ $t(marketLabel(o.want.key)) }}</span>
          <input v-model.number="bids[o.id]" type="number" :min="nextMinBid(o)" :placeholder="String(nextMinBid(o))" inputmode="numeric" />
          <button :disabled="busy || o.auction.bid?.uid === me" @click="bid(o)">{{ $t('Bieten') }}</button>
        </div>
        <div class="buyrow">
          <span>{{ o.auction ? $t('Sofortkauf') : $t('Preis') }}: <b>{{ fmt(o.want.amount) }} {{ $t(marketLabel(o.want.key)) }}</b></span>
          <button :class="['buy', { armed: armedBuy === o.id }]" :disabled="busy || missingFor(o) > 0" @click="askBuy(o)">{{ armedBuy === o.id ? $t(`Wirklich? ${fmt(o.want.amount)} ${marketLabel(o.want.key)} zahlen`) : $t('Sofort kaufen') }}</button>
        </div>
        <div class="pricerow"><span :class="['pp', priceClass(o)]">{{ priceClass(o) === 'cheap' ? '▼ ' : priceClass(o) === 'dear' ? '▲ ' : '' }}{{ $t(`${pricePct(o)} % des üblichen Werts`) }}</span><span v-if="missingFor(o) > 0" class="lack">{{ $t(`Dir fehlen ${fmt(missingFor(o))} ${marketLabel(o.want.key)}`) }}</span></div>
      </li>
    </ul>

    <template v-if="mine.length">
      <h5>{{ $t(`Deine Angebote (${mine.length}/${MARKET_MAX_OPEN})`) }}</h5>
      <ul class="olist">
        <li v-for="o in mine" :key="o.id" class="own">
          <div class="row1"><span class="give">{{ fmt(o.give.amount) }}× {{ $t(marketLabel(o.give.key)) }}</span><span class="arrow">{{ $t('für') }}</span><span class="want">{{ fmt(o.want.amount) }} {{ $t(marketLabel(o.want.key)) }}</span></div>
          <div class="row2">
            <span>{{ o.auction ? (o.auction.bid ? $t(`Gebot ${fmt(o.auction.bid.amount)} von ${o.auction.bid.name}`) : $t('noch kein Gebot')) + ' · ' : '' }}{{ o.expiresAt > now ? $t(`läuft noch ${fmtDur(o.expiresAt - now)}`) : $t('wird gerade abgerechnet') }}</span>
            <button v-if="!o.auction?.bid" :disabled="busy" @click="cancel(o)">{{ $t('Zurückziehen') }}</button>
          </div>
        </li>
      </ul>
    </template>

    <h5>{{ $t('Neues Angebot') }}</h5>
    <div class="form">
      <label>{{ $t('Ich gebe') }}<input v-model.number="giveN" type="number" min="1" inputmode="numeric" />
        <select v-model="give">
          <optgroup :label="$t('Rohstoffe & Güter')"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(marketLabel(k)) }}</option></optgroup>
          <optgroup v-if="ownedFrags.length" :label="$t('Deine Fragmente')"><option v-for="k in ownedFrags" :key="k" :value="k">{{ $t(marketLabel(k)) }} ({{ have(k) }})</option></optgroup>
        </select></label>
      <label>{{ isAuction ? $t('Sofortkauf') : $t('und will') }}<input v-model.number="wantN" type="number" min="1" inputmode="numeric" />
        <select v-model="want"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(marketLabel(k)) }}</option></select></label>
      <label class="chk"><input v-model="isAuction" type="checkbox" /> {{ $t('Als Auktion') }}</label>
      <template v-if="isAuction">
        <label>{{ $t('Mindestgebot') }}<input v-model.number="minBid" type="number" min="1" inputmode="numeric" /><select v-model.number="hours"><option v-for="h in AUCTION_HOURS" :key="h" :value="h">{{ $t(`${h} Stunden`) }}</option></select></label>
      </template>
      <div class="helper">
        <button type="button" :disabled="give === want" @click="fairWant">{{ $t('💡 Fairer Preis für meine Menge') }}</button>
        <button type="button" :disabled="give === want" @click="fairGive">{{ $t('💡 Ich brauche die Menge – was muss ich bieten?') }}</button>
        <small class="sug">{{ give === want ? $t('Wähle zwei verschiedene Waren.') : `${$t('Vorschlag')}: ${hint}` }}</small>
      </div>
      <p :class="['ratio', { bad: !valid || !inRange }]" role="status">{{ $t(`Preis: ${(ratio * 100).toFixed(0)} % des üblichen Werts (erlaubt ${rangeMin}–${rangeMax} %) · du hast ${fmt(have(give))}`) }}</p>
      <p v-if="isNewbie" class="ratio">{{ $t('Neue Konten (unter 3 Tagen) handeln nur zu Preisen zwischen 60 % und 160 % des üblichen Werts.') }}</p>
      <p v-if="valid && inRange" class="ratio">{{ $t(`Nach ${MARKET_FEE * 100} % Gebühr erhältst du ${fmt(netGet)} ${marketLabel(want)}.`) }}</p>
      <button class="go" :disabled="busy || !valid || have(give) < giveN || mine.length >= MARKET_MAX_OPEN" @click="create">{{ isAuction ? $t('Auktion starten') : $t('Angebot einstellen') }}</button>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.market { margin-top: 14px; display: grid; gap: 6px; }
h4 { margin: 0; font-family: var(--display); color: #ffe39a; display: flex; align-items: center; gap: 6px; }
h5 { margin: 6px 0 0; font-size: 12px; color: #9fb4ff; }
.lead { margin: 0; font-size: 11.5px; color: var(--muted); } .lead b { color: #ffe39a; }
.seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 3px; border-radius: 11px; background: rgba(8,12,30,0.6); border: 1px solid var(--line); }
.seg button { display: inline-flex; justify-content: center; align-items: center; gap: 4px; border-radius: 8px; padding: 5px; font-size: 11.5px; background: transparent; border-color: transparent; }
.seg button.on { background: linear-gradient(100deg, rgba(255,215,106,0.25), rgba(255,179,106,0.2)); border-color: rgba(255,215,106,0.5); color: #fff; }
.olist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.olist li { border-radius: 12px; padding: 8px 10px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(255,227,154,0.18); display: grid; gap: 4px; }
.olist li.auc { border-color: rgba(201,182,255,0.4); }
.olist li.own { border-color: rgba(127,227,255,0.3); }
.olist .empty { font-size: 12px; color: var(--muted); }
.row1 { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; font-weight: 600; }
.give { color: #7dffb0; } .want { color: #ffe39a; } .arrow { font-size: 11px; color: var(--muted); font-weight: 400; }
.row2 { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); }
.row2 button, .bidrow button, .buyrow button { border-radius: 9px; padding: 4px 10px; font-size: 12px; white-space: nowrap; }
.bidrow { display: grid; grid-template-columns: 1fr 80px auto; gap: 5px; align-items: center; font-size: 11.5px; color: #d9ceff; }
.bidrow input { min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 4px; font: inherit; }
.buyrow { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
.buyrow b { color: #ffe39a; }
.buy { color: #1a1204 !important; border: none !important; background: linear-gradient(100deg, #ffd76a, #ffb36a) !important; font-weight: 700; }
.buy.armed { outline: 2px solid #ff9f7a; }
.buy:disabled { color: var(--text) !important; background: rgba(40,52,110,0.6) !important; }
.form { display: grid; gap: 5px; }
.form label { display: grid; grid-template-columns: 70px 1fr 1fr; gap: 5px; align-items: center; font-size: 12px; }
.form label.chk { display: flex; gap: 6px; }
.form input, .form select { min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 5px; font: inherit; }
.helper { display: grid; gap: 4px; } .helper button { border-radius: 9px; padding: 6px 8px; font-size: 11.5px; } .helper small { font-size: 10.5px; color: var(--muted); }
.sortrow { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--muted); } .sortrow select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 3px 6px; font: inherit; }
.pricerow { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 10px; font-size: 10.5px; color: var(--muted); }
.pp.cheap { color: var(--mint); } .pp.dear { color: #ffb36a; } .lack { color: #ff9f7a; }
.helper .sug { font-size: 11.5px; color: var(--cyan); }
.ratio { margin: 0; font-size: 11px; color: #9fe8ff; } .ratio.bad { color: #ff8a8a; }
.go { border-radius: 10px; padding: 7px; font-weight: 700; color: #1a1204; border: none; background: linear-gradient(100deg, #ffd76a, #ffb36a); }
.go:disabled { color: var(--text); background: rgba(40,52,110,0.6); }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
