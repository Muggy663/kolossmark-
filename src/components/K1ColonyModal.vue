<script setup lang="ts">
// Kolonie-Fenster (v0.106 k1): Übersicht, Ausbau, Gebäude, Umbenennen und Auflösen aller Kolonien.
import { computed, ref } from 'vue'
import { X, Fish, ArrowLeft, Pencil, MapPin, Check, Hammer, Pickaxe, Gem, Flame, Package, Egg, Handshake, Radar, Rocket, Lock } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { RES_LABEL as labels, fmt } from '../format'
import { t as tl } from '../i18n'
import { useEscClose } from '../escClose'
import { RESOURCE_KEYS, type PlayerState } from '../shared/economy'
import {
  TAME_WINS, TAME_COST, COLONY_MAX_LEVEL, COLONY_FIRST_HERZ, COLONY_LAUNCH_LEVEL, COLONY_MODULES, COLONY_MODULE_MAX, colonySlots, colonyOutput, colonyTotal,
  colonyUpgradeCost, colonyModuleCost, colonyModuleBlock, colonyModuleSum, nextColonySlotHerz, type ColonyModuleKey,
} from '../shared/colonies'
import { colonyWhere, colonyFreeSlots, colonyModuleNow, colonyEmpireCapped, COLONY_PRODUCER_KEYS, COLONY_EMPIRE_KEYS, AREA_LABEL } from '../shared/k1colony'

const props = defineProps<{ live: PlayerState; now: number; focus?: string | null }>()
const emit = defineEmits<{ close: []; heart: [level: number | null]; map: [id: string] }>()
useEscClose(() => { if (sel.value && !askRelease.value) sel.value = null; else emit('close') })

const list = computed(() => props.live.colonies ?? [])
const herz = computed(() => props.live.buildings.nervenzentrum)
const slots = computed(() => colonySlots(herz.value))
const nextHerz = computed(() => nextColonySlotHerz(herz.value))
const total = computed(() => colonyTotal(list.value))
const sel = ref<string | null>(props.focus && list.value.some((c) => c.id === props.focus) ? props.focus : null)
const cur = computed(() => list.value.find((c) => c.id === sel.value) ?? null)
const lvCap = computed(() => Math.min(COLONY_MAX_LEVEL, herz.value + 2))
const busy = ref(false)
const error = ref('')
const askRelease = ref(false)
const renaming = ref(false)
const nameDraft = ref('')

const ICONS: Record<ColonyModuleKey, unknown> = { erzader: Pickaxe, kristallgarten: Gem, plasmaquelle: Flame, brutstation: Egg, speicherkammer: Package, handelsposten: Handshake, sonarboje: Radar }
const where = (id: string) => colonyWhere(id, props.now)
const whereText = (id: string) => { const w = where(id); return w ? `${tl(AREA_LABEL[w.area])} · ${Math.round(w.x)} / ${Math.round(w.y)}` : '' }
const afford = (c: Record<(typeof RESOURCE_KEYS)[number], number>) => RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k])
const lack = (c: Record<(typeof RESOURCE_KEYS)[number], number>) => {
  const l = RESOURCE_KEYS.filter((k) => props.live.res[k] < c[k]).map((k) => `${fmt(c[k] - props.live.res[k])} ${tl(labels[k])}`)
  return l.length ? tl(`Es fehlen: ${l.join(', ')}`) : ''
}
const outText = (o: { erz: number; kristall: number; plasma: number }) => tl(`+${fmt(o.erz)} Erz · +${fmt(o.kristall)} Kristall · +${fmt(o.plasma)} Plasma /h`)

function open(id: string) { sel.value = id; error.value = ''; askRelease.value = false; renaming.value = false }
function back() { sel.value = null; error.value = ''; askRelease.value = false; renaming.value = false }
async function run(fn: () => Promise<unknown>, okTitle?: string, okText?: string) {
  error.value = ''; busy.value = true
  try { await fn(); if (okTitle) toast(okTitle, okText ?? '', 'success', 2800) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const upgrade = (id: string) => run(() => api.upgradeColony({ id }), tl('⬆ Kolonie ausgebaut'))
const build = (id: string, k: ColonyModuleKey) => run(() => api.upgradeColonyModule({ id, module: k }), tl('⬆ Gebäude ausgebaut'), tl(COLONY_MODULES[k].name))
async function release(id: string) {
  const name = cur.value?.name ?? ''
  await run(async () => { await api.releaseColony({ id }); askRelease.value = false; sel.value = null; toast(tl('Kolonie aufgelöst'), tl(`${name} zieht wieder frei. Der Platz ist frei.`), 'info', 4000) })
}
function startRename() { nameDraft.value = cur.value?.name ?? ''; renaming.value = true }
async function saveRename(id: string) {
  const name = nameDraft.value.trim()
  if (name.length < 2 || name.length > 24) { error.value = tl('Der Name braucht 2 bis 24 Zeichen und darf keine Links enthalten.'); return }
  await run(async () => { await api.renameColony({ id, name }); renaming.value = false })
}
</script>
<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal k1col" role="dialog" aria-modal="true" :aria-label="$t('Kolonien')">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>

      <!-- Übersicht -->
      <template v-if="!cur">
        <h2><Fish :size="20" /> {{ $t('Kolonien') }} <span class="cnt">{{ list.length }}/{{ slots }}</span></h2>
        <p v-if="list.length" class="sum" role="status">{{ outText(total) }}</p>

        <div v-if="!list.length" class="empty">
          <p>{{ $t('Kolonien sind gezähmte wilde Kolosse. Sie ziehen weiter ihre eigene Bahn und liefern rund um die Uhr Rohstoffe in dein Lager. Man kann sie ausbauen und bebauen. Andere Kommandanten können sie nicht überfallen.') }}</p>
          <ol class="steps">
            <li>{{ $t(`Besiege einen wilden Koloss ${TAME_WINS}-mal.`) }}</li>
            <li>{{ $t('Öffne sein Zielfenster auf der Karte und tippe auf „Zähmen“.') }}</li>
            <li>{{ $t(`Kosten: ${fmt(TAME_COST.res.erz)} Erz · ${fmt(TAME_COST.res.kristall)} Kristall · ${fmt(TAME_COST.res.plasma)} Plasma · ${TAME_COST.splitter} Sternensplitter · ${TAME_COST.perlen} Leerenperlen.`) }}</li>
          </ol>
          <p class="hint">{{ $t(`Erste Kolonie ab Kolossherz ${COLONY_FIRST_HERZ}, weitere ab 11, 14 und 18.`) }} <b>{{ $t(`Dein Kolossherz: ${herz}`) }}</b></p>
        </div>

        <ul v-else class="cards">
          <li v-for="c in list" :key="c.id">
            <button type="button" class="card" @click="open(c.id)">
              <span class="ch"><strong>{{ c.name }}</strong><span class="lv">{{ $t(`Stufe ${c.level}`) }}</span></span>
              <span class="out">{{ outText(colonyOutput(c)) }}</span>
              <span class="meta">
                <span>{{ $t(`${colonyModuleSum(c)}/${c.level} Bauplätze`) }}</span>
                <span v-if="colonyFreeSlots(c)" class="free"><Hammer :size="12" /> {{ $t(`${colonyFreeSlots(c)} frei`) }}</span>
                <span v-if="c.level >= COLONY_LAUNCH_LEVEL" class="free"><Rocket :size="12" /> {{ $t('Start möglich') }}</span>
              </span>
              <span v-if="whereText(c.id)" class="pos"><MapPin :size="12" /> {{ whereText(c.id) }}</span>
            </button>
          </li>
        </ul>

        <p v-if="list.length >= slots && nextHerz" class="hint slot">
          <Lock :size="13" /> {{ $t(`Alle Kolonieplätze belegt. Der nächste Platz öffnet sich mit Kolossherz ${nextHerz} (du hast ${herz}).`) }}
          <button type="button" class="sm ghost" @click="emit('heart', nextHerz)">{{ $t('Zum Kolossherz') }}</button>
        </p>
        <p v-else-if="list.length < slots" class="hint slot">{{ $t(`${slots - list.length} Kolonieplatz frei: Zähme einen wilden Koloss im Zielfenster auf der Karte.`) }}</p>
        <p v-else-if="!list.length && nextHerz" class="hint slot">
          <Lock :size="13" /> {{ $t(`Erster Kolonieplatz ab Kolossherz ${nextHerz}.`) }}
          <button type="button" class="sm ghost" @click="emit('heart', nextHerz)">{{ $t('Zum Kolossherz') }}</button>
        </p>
      </template>

      <!-- Detail -->
      <template v-else>
        <button type="button" class="back" @click="back"><ArrowLeft :size="15" /> {{ $t('Alle Kolonien') }}</button>
        <h2 v-if="!renaming"><Fish :size="20" /> {{ cur.name }}
          <button type="button" class="ico" :title="$t('Umbenennen')" :aria-label="$t('Umbenennen')" @click="startRename"><Pencil :size="14" /></button>
        </h2>
        <form v-else class="rn" @submit.prevent="saveRename(cur.id)">
          <input v-model="nameDraft" maxlength="24" :aria-label="$t('Name der Kolonie')" autocomplete="off" />
          <button type="submit" class="sm" :disabled="busy"><Check :size="14" /> {{ $t('Speichern') }}</button>
          <button type="button" class="sm ghost" @click="renaming = false">{{ $t('Abbrechen') }}</button>
        </form>
        <p class="sum">{{ $t(`Stufe ${cur.level}`) }} <small>/ {{ lvCap }}</small> · {{ outText(colonyOutput(cur)) }}</p>
        <p v-if="whereText(cur.id)" class="pos big"><MapPin :size="13" /> {{ whereText(cur.id) }}
          <button v-if="where(cur.id)?.area !== 'vorrh'" type="button" class="sm ghost" @click="emit('map', cur.id)">{{ $t('Auf der Karte zeigen') }}</button></p>
        <p class="hint">{{ cur.level >= COLONY_LAUNCH_LEVEL ? $t('Brutbucht offen: Angriffe und Spionage können hier starten (Zielfenster → Start von).') : $t(`Ab Kolonie-Stufe ${COLONY_LAUNCH_LEVEL} können Flotten von hier starten.`) }}</p>

        <section class="blk" :aria-label="$t('Ausbau')">
          <h3>{{ $t('Ausbau') }}</h3>
          <template v-if="cur.level < lvCap">
            <p class="up">➜ {{ outText(colonyOutput({ ...cur, level: cur.level + 1 })) }}</p>
            <div class="cost"><span v-for="k in RESOURCE_KEYS" :key="k" :class="k" :style="{ opacity: live.res[k] >= colonyUpgradeCost(cur.level + 1)[k] ? 1 : 0.45 }">{{ $t(labels[k]) }} {{ fmt(colonyUpgradeCost(cur.level + 1)[k]) }}</span></div>
            <p v-if="lack(colonyUpgradeCost(cur.level + 1))" class="lack">{{ lack(colonyUpgradeCost(cur.level + 1)) }}</p>
            <button type="button" class="main" :disabled="busy || !afford(colonyUpgradeCost(cur.level + 1))" @click="upgrade(cur.id)">{{ $t('Kolonie ausbauen (sofort)') }}</button>
          </template>
          <p v-else-if="cur.level >= COLONY_MAX_LEVEL" class="hint">{{ $t('Diese Kolonie ist voll ausgebaut.') }}</p>
          <p v-else class="hint">
            {{ $t('Baue zuerst dein Kolossherz aus (Kolonien höchstens Herz + 2).') }}
            <button type="button" class="sm ghost" @click="emit('heart', herz + 1)">{{ $t('Zum Kolossherz') }}</button>
          </p>
        </section>

        <section class="blk" :aria-label="$t('Kolonie-Gebäude')">
          <h3>{{ $t('Kolonie-Gebäude') }} <span>{{ $t(`${colonyModuleSum(cur)}/${cur.level} Bauplätze`) }}</span></h3>
          <p class="hint">{{ $t('Jede Gebäudestufe belegt einen Bauplatz. Mehr Bauplätze gibt es mit höherer Kolonie-Stufe. Gebäude stehen sofort.') }}</p>
          <h4>{{ $t('Förderung dieser Kolonie') }}</h4>
          <ul class="mods">
            <li v-for="k in COLONY_PRODUCER_KEYS" :key="k">
              <span class="mn"><component :is="ICONS[k]" :size="15" /> {{ $t(COLONY_MODULES[k].name) }} <b>{{ cur.modules?.[k] ?? 0 }}/{{ COLONY_MODULE_MAX }}</b></span>
              <small>{{ $t(COLONY_MODULES[k].desc) }}<template v-if="colonyModuleNow(list, cur, k)"> · {{ $t(colonyModuleNow(list, cur, k)) }}</template></small>
              <span v-if="!colonyModuleBlock(cur, k)" class="cost"><span v-for="r in RESOURCE_KEYS" :key="r" :class="r" :style="{ opacity: live.res[r] >= colonyModuleCost((cur.modules?.[k] ?? 0) + 1)[r] ? 1 : 0.45 }">{{ $t(labels[r]) }} {{ fmt(colonyModuleCost((cur.modules?.[k] ?? 0) + 1)[r]) }}</span></span>
              <button type="button" class="mb" :disabled="busy || !!colonyModuleBlock(cur, k) || !afford(colonyModuleCost((cur.modules?.[k] ?? 0) + 1))" :title="colonyModuleBlock(cur, k) ? $t(colonyModuleBlock(cur, k) ?? '') : lack(colonyModuleCost((cur.modules?.[k] ?? 0) + 1))" @click="build(cur.id, k)">{{ colonyModuleBlock(cur, k) ? ((cur.modules?.[k] ?? 0) >= COLONY_MODULE_MAX ? $t('Max') : $t('Voll')) : $t('Bauen') }}</button>
            </li>
          </ul>
          <h4>{{ $t('Wirkung auf dein ganzes Reich') }}</h4>
          <ul class="mods">
            <li v-for="k in COLONY_EMPIRE_KEYS" :key="k">
              <span class="mn"><component :is="ICONS[k]" :size="15" /> {{ $t(COLONY_MODULES[k].name) }} <b>{{ cur.modules?.[k] ?? 0 }}/{{ COLONY_MODULE_MAX }}</b></span>
              <small>{{ $t(COLONY_MODULES[k].desc) }}<template v-if="colonyModuleNow(list, cur, k)"> · {{ $t(colonyModuleNow(list, cur, k)) }}</template><template v-if="colonyEmpireCapped(list, k)"> · {{ $t('Obergrenze erreicht') }}</template></small>
              <span v-if="!colonyModuleBlock(cur, k)" class="cost"><span v-for="r in RESOURCE_KEYS" :key="r" :class="r" :style="{ opacity: live.res[r] >= colonyModuleCost((cur.modules?.[k] ?? 0) + 1)[r] ? 1 : 0.45 }">{{ $t(labels[r]) }} {{ fmt(colonyModuleCost((cur.modules?.[k] ?? 0) + 1)[r]) }}</span></span>
              <button type="button" class="mb" :disabled="busy || !!colonyModuleBlock(cur, k) || !afford(colonyModuleCost((cur.modules?.[k] ?? 0) + 1))" :title="colonyModuleBlock(cur, k) ? $t(colonyModuleBlock(cur, k) ?? '') : lack(colonyModuleCost((cur.modules?.[k] ?? 0) + 1))" @click="build(cur.id, k)">{{ colonyModuleBlock(cur, k) ? ((cur.modules?.[k] ?? 0) >= COLONY_MODULE_MAX ? $t('Max') : $t('Voll')) : $t('Bauen') }}</button>
            </li>
          </ul>
        </section>

        <section class="blk rel">
          <button v-if="!askRelease" type="button" class="sm ghost danger" :disabled="busy" @click="askRelease = true">{{ $t('Kolonie auflösen') }}</button>
          <template v-else>
            <p class="hint">{{ $t(`${cur.name} wird wieder wild und zieht frei weiter. Stufe und Kolonie-Gebäude gehen verloren, es gibt nichts zurück. Deine Siege über ihn bleiben gezählt, du kannst ihn später erneut zähmen.`) }}</p>
            <button type="button" class="sm danger" :disabled="busy" @click="release(cur.id)">{{ $t('Ja, auflösen') }}</button>
            <button type="button" class="sm ghost" :disabled="busy" @click="askRelease = false">{{ $t('Abbrechen') }}</button>
          </template>
        </section>
      </template>

      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>
  </div>
</template>
<style scoped>
/* v0.106.3: Fenster-Ebene wie bei den übrigen Fenstern (fehlte: das Fenster lag sonst unsichtbar unter Karte und Stadt) */
.overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 10px; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.modal { position: relative; width: min(560px, calc(100vw - 20px)); box-sizing: border-box; padding: 16px 18px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,26,60,0.96), rgba(8,11,28,0.98)); border: 1px solid var(--line-strong, rgba(150,180,255,0.3)); box-shadow: 0 18px 50px rgba(0,0,0,0.5); }
.x { position: sticky; top: 0; float: right; z-index: 2; width: 40px; height: 40px; padding: 0 !important; display: grid; place-items: center; border-radius: 12px; }
.k1col { max-width: 560px; max-height: min(88vh, 860px); overflow-y: auto; overscroll-behavior: contain; }
@media (max-height: 520px) { .k1col { max-height: calc(100vh - 20px); } }
/* Karten in der Übersicht auf dem Handy deckender (ohne Weichzeichner war die Auswahl fast unsichtbar) */
.card { background: linear-gradient(160deg, rgba(60,40,120,0.55), rgba(16,20,48,0.9)) !important; }
.k1col h2 { margin: 0 0 6px; display: flex; align-items: center; gap: 8px; font-family: var(--display); color: #c9b6ff; padding-right: 34px; }
.k1col h2 .cnt { margin-left: auto; font-size: 12px; color: var(--muted); font-family: var(--font); }
.k1col h3 { margin: 0 0 6px; font-family: var(--display); font-size: 14px; display: flex; justify-content: space-between; }
.k1col h3 span { font-size: 11px; font-weight: 400; color: var(--muted); }
.k1col h4 { margin: 10px 0 4px; font-size: 12px; color: var(--cyan, #7fe3ff); font-weight: 600; }
.sum { margin: 0 0 8px; font-size: 13px; color: var(--mint, #7dffb0); }
.sum small { color: var(--muted); }
.hint { font-size: 12px; color: var(--muted); margin: 4px 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.empty p { font-size: 13px; margin: 0 0 8px; }
.steps { margin: 0 0 8px; padding-left: 20px; font-size: 13px; display: grid; gap: 3px; }
.cards { list-style: none; margin: 0 0 8px; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; }
.card { width: 100%; text-align: left; display: grid; gap: 4px; padding: 10px 11px; border-radius: 14px; background: linear-gradient(160deg, rgba(60,40,120,0.4), rgba(10,14,34,0.55)); border: 1px solid rgba(201,182,255,0.3); color: var(--text); cursor: pointer; transition: transform .25s cubic-bezier(.2,.8,.3,1), border-color .25s; }
.card:hover, .card:focus-visible { transform: translateY(-2px); border-color: rgba(201,182,255,0.7); }
.ch { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.ch .lv { font-size: 12px; color: #c9b6ff; white-space: nowrap; }
.out { font-size: 12px; color: var(--gold, #ffd76a); }
.meta { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 11px; color: var(--muted); }
.meta .free { color: var(--mint, #7dffb0); display: inline-flex; align-items: center; gap: 3px; }
.pos { font-size: 11px; color: var(--muted); display: inline-flex; align-items: center; gap: 4px; margin: 0; }
.pos.big { font-size: 12px; margin-bottom: 4px; flex-wrap: wrap; }
.back { background: transparent; border: 0; color: var(--cyan, #7fe3ff); display: inline-flex; align-items: center; gap: 4px; padding: 4px 0; font-size: 12px; cursor: pointer; margin-bottom: 4px; }
.ico { background: transparent; border: 1px solid var(--line); border-radius: 8px; width: 28px; height: 28px; padding: 0; display: inline-grid; place-items: center; color: var(--muted); cursor: pointer; }
.rn { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.rn input { flex: 1 1 160px; min-width: 0; }
.blk { margin-top: 10px; padding: 10px 11px; border-radius: 14px; background: rgba(10,14,34,0.45); border: 1px solid rgba(201,182,255,0.18); }
.up { margin: 0 0 4px; font-size: 12px; color: var(--mint, #7dffb0); }
.cost { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 11px; margin: 2px 0; }
.lack { margin: 2px 0 6px; font-size: 11px; color: #ff9fae; }
.main { width: 100%; min-height: 40px; border-radius: 10px; font-weight: 600; }
.mods { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.mods li { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; font-size: 12px; }
.mods li > :not(.mb) { grid-column: 1; }
.mn { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.mods small { color: var(--muted); }
.mb { grid-column: 2; grid-row: 1 / span 3; min-width: 72px; min-height: 40px; padding: 6px 10px; border-radius: 10px; font-weight: 600; font-size: 12px; }
.rel { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.rel .hint { flex: 1 1 100%; }
.k1col .sm { padding: 5px 11px; min-height: 32px; font-size: 12px; border-radius: 10px; }
.k1col .sm.ghost { background: rgba(127,227,255,0.08); border: 1px solid rgba(127,227,255,0.3); color: var(--cyan, #7fe3ff); }
.k1col .sm.danger { background: rgba(255,107,129,0.14); border: 1px solid rgba(255,107,129,0.45); color: #ffb3bf; }
.k1col .sm.ghost.danger { background: transparent; border-color: rgba(255,107,129,0.3); color: #ff9fae; }
.err { color: #ff9fae; font-size: 12px; margin: 8px 0 0; }
@media (max-width: 760px), (max-height: 520px) { .k1col { max-height: 92vh; padding-bottom: 18px; } .cards { grid-template-columns: 1fr; } }
@media (max-height: 520px) and (min-width: 600px) { .cards { grid-template-columns: repeat(2, 1fr); } }
@media (prefers-reduced-motion: reduce) { .card { transition: none; } .card:hover { transform: none; } }
</style>
