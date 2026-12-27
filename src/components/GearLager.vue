<script setup lang="ts">
// Ausrüstungslager: Material, Stücke, Verstärken und Schmieden direkt im Lager, Anlegen bei einem Kommandanten, Zerlegen.
import { computed, ref, watch } from 'vue'
import { api, failMsg } from '../firebase'
import { HEROES, HERO_KEYS, isActiveHero, type HeroKey } from '../shared/heroes'
import {
  GEAR_MATS, MAT_LABEL, MAT_HINT, TIER_NAMES, TIER_COLORS, TIER_MAX, INV_MAX, SLOT_DEF, DROPS, SOURCE_LABEL, enhanceCost, forgeCost, levelCap, salvageValue, canAfford, gearPct, type GearSource, type GearItem,
} from '../shared/gear'
import { myHeroes, gearState } from '../heroStore'
import { costParts, doEnhance, doForge } from '../gearActions'
import GearIcon from './GearIcon.vue'
import { t, intlLocale } from '../i18n'

// Neue Stücke merken wir uns lokal: ein Punkt am Stück, bis du es angetippt hast
const SEEN_KEY = 'km-lager-gesehen'
const seen = ref<Set<string> | null>(null)
try { const raw = localStorage.getItem(SEEN_KEY); seen.value = raw ? new Set<string>(JSON.parse(raw)) : null } catch { seen.value = null }
const nf = () => new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1, signDisplay: 'always' })
const pct1 = (x: number) => nf().format(Math.round(x * 10) / 10)

const inv = computed(() => [...(gearState.value.inv ?? [])].sort((a, b) => b.tier - a.tier || b.lv - a.lv))
const sel = ref('')
const item = computed<GearItem | undefined>(() => inv.value.find((i) => i.id === sel.value))
const busy = ref(false)
const helpOpen = ref(false)
const active = computed(() => HERO_KEYS.filter((k) => isActiveHero(myHeroes.value[k])))
const enh = computed(() => (item.value ? enhanceCost(item.value) : null))
const forge = computed(() => (item.value ? forgeCost(item.value) : null))
const back = computed(() => (item.value ? salvageValue(item.value) : null))
const SOURCES = Object.keys(DROPS) as GearSource[]
const mat = (k: (typeof GEAR_MATS)[number]) => gearState.value.mats?.[k] ?? 0

async function run(f: () => Promise<unknown>) { if (busy.value) return; busy.value = true; try { await f() } finally { busy.value = false } }
const enhance = (n: number) => run(() => doEnhance({ itemId: sel.value }, n))
const forgeIt = () => run(() => doForge({ itemId: sel.value }))
const equipTo = (h: HeroKey) => run(async () => { try { await api.equipGear({ hero: h, itemId: sel.value }); sel.value = '' } catch (e) { failMsg(e) } })
const salvage = () => {
  if (item.value && item.value.tier >= 3 && !confirmSalv.value) { confirmSalv.value = true; return }
  return run(salvageOne)
}
const salvageOne = async () => { try { await api.salvageGear({ itemIds: [sel.value] }); sel.value = '' } catch (e) { failMsg(e) } }
// Sammel-Zerlegen: erst Anzahl zeigen, dann mit zweitem Tipp ausführen
const lowCount = computed(() => inv.value.filter((i) => i.tier <= 1 && i.lv === 0).length)
const confirmLow = ref(false)
let lowTimer: ReturnType<typeof setTimeout> | null = null
watch(lowCount, () => { confirmLow.value = false })
function askLow() {
  if (!confirmLow.value) { confirmLow.value = true; if (lowTimer) clearTimeout(lowTimer); lowTimer = setTimeout(() => { confirmLow.value = false }, 6000); return }
  confirmLow.value = false
  void salvageLow()
}
const nearFull = computed(() => inv.value.length >= INV_MAX - 3)
const salvageLow = () => run(async () => {
  const ids = inv.value.filter((i) => i.tier <= 1 && i.lv === 0).map((i) => i.id)
  if (!ids.length) return
  try { await api.salvageGear({ itemIds: ids }); sel.value = '' } catch (e) { failMsg(e) }
})
function saveSeen() {
  const ids = new Set((gearState.value.inv ?? []).map((i) => i.id))
  const keep = [...(seen.value ?? [])].filter((id) => ids.has(id))
  seen.value = new Set(keep)
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(keep)) } catch { /* kein Speicher */ }
}
if (seen.value == null) { seen.value = new Set((gearState.value.inv ?? []).map((i) => i.id)); saveSeen() }
const isNew = (i: GearItem) => !!seen.value && !seen.value.has(i.id)
const newCount = computed(() => inv.value.filter(isNew).length)
function pick(i: GearItem) {
  sel.value = sel.value === i.id ? '' : i.id
  if (seen.value && !seen.value.has(i.id)) { seen.value.add(i.id); saveSeen() }
}
const cellLabel = (i: GearItem) => `${t(SLOT_DEF[i.slot].name)}, ${t(TIER_NAMES[i.tier])}, ${t(`Stufe ${i.lv}`)}`
// Was noch fehlt, damit Verstärken oder Schmieden geht
const lacking = computed(() => costParts(enh.value ?? forge.value ?? null).filter((c) => !c.ok).map((c) => ({ k: c.k, label: c.label, n: c.n - mat(c.k) })))
// Wertvolle Stücke (ab Lila) erst nach zweitem Tippen zerlegen
const confirmSalv = ref(false)
watch(sel, () => { confirmSalv.value = false })
// Was ein Kommandant gerade in diesem Platz trägt und was sich ändern würde
const wornAt = (h: HeroKey) => (item.value ? myHeroes.value[h]?.gear?.[item.value.slot] : undefined)
const deltaOf = (h: HeroKey) => { const w = wornAt(h); return item.value ? gearPct(item.value) - (w ? gearPct(w) : 0) : 0 }
const deltaText = (h: HeroKey) => (wornAt(h) ? pct1(deltaOf(h)) + ' %' : t('frei'))
const deltaTitle = (h: HeroKey) => { const w = wornAt(h); return w ? t(`Ersetzt ${t(TIER_NAMES[w.tier])}, Stufe ${w.lv}: Hauptwert ${pct1(deltaOf(h))} %`) : t('Platz ist frei') }
const hasLow = computed(() => inv.value.some((i) => i.tier <= 1 && i.lv === 0))
</script>

<template>
  <div class="gl">
    <div class="mats">
      <span v-for="k in GEAR_MATS" :key="k" class="m" :class="k" :title="$t(MAT_HINT[k])"><b>{{ mat(k) }}</b> {{ $t(MAT_LABEL[k]) }}</span>
    </div>
    <p class="cap">{{ $t(`Lager: ${inv.length} / ${INV_MAX} Stücke`) }}<span v-if="newCount" class="newtag">{{ $t(`${newCount} neu`) }}</span><button v-if="hasLow" :class="['lowbtn', { danger: confirmLow }]" :disabled="busy" @click="askLow()">{{ confirmLow ? $t(`Wirklich ${lowCount} Stücke zerlegen?`) : $t('Graue und grüne Stufe 0 zerlegen') }}</button></p>
    <p v-if="nearFull" class="fullwarn" role="status">{{ inv.length >= INV_MAX ? $t('Lager voll: neue Ausrüstung verfällt. Zerlege Stücke, die du nicht brauchst.') : $t(`Das Lager ist fast voll (${inv.length} / ${INV_MAX}). Zerlege Stücke, die du nicht brauchst.`) }}</p>
    <div v-if="inv.length" class="grid">
      <button v-for="i in inv" :key="i.id" type="button" class="cell" :class="{ on: sel === i.id, new: isNew(i) }" :aria-pressed="sel === i.id" :aria-label="cellLabel(i)" @click="pick(i)">
        <GearIcon :gslot="i.slot" :tier="i.tier" :lv="i.lv" :size="46" :on="sel === i.id" />
      </button>
    </div>
    <p v-else class="empty">{{ $t('Noch nichts im Lager. Beute fällt bei Raubzügen, Uralten, Schwärmen, im Leerenturm, bei Tauchgängen, Missionen und der Splitterjagd.') }}</p>

    <div v-if="item" class="detail" :style="{ '--tc': TIER_COLORS[item.tier] }">
      <p class="dh"><b>{{ $t(SLOT_DEF[item.slot].name) }}</b> <span class="rar">{{ $t(TIER_NAMES[item.tier]) }}</span> · {{ $t(`Stufe ${item.lv} / ${levelCap(item.tier)}`) }} · <span class="v">{{ pct1(gearPct(item)) }} % {{ $t('Hauptwert') }}</span></p>
      <div v-if="enh" class="act">
        <span class="cl"><span v-for="c in costParts(enh)" :key="c.k" :class="{ no: !c.ok }">{{ c.n }} {{ c.label }}</span></span>
        <button class="go" :disabled="busy || !canAfford(gearState.mats, enh)" @click="enhance(1)">{{ $t('Verstärken') }}</button>
        <button :disabled="busy || !canAfford(gearState.mats, enh)" @click="enhance(10)">×10</button>
      </div>
      <div v-else-if="forge" class="act">
        <span class="cl"><span v-for="c in costParts(forge)" :key="c.k" :class="{ no: !c.ok }">{{ c.n }} {{ c.label }}</span></span>
        <button class="go" :disabled="busy || !canAfford(gearState.mats, forge)" @click="forgeIt()">{{ $t('Schmieden zu') }} {{ $t(TIER_NAMES[item.tier + 1]) }}</button>
      </div>
      <p v-else-if="item.tier >= TIER_MAX" class="hint">{{ $t('Höchste Seltenheit und Stufe erreicht.') }}</p>
      <p v-if="lacking.length" class="hint miss">{{ $t('Es fehlen noch:') }} <span v-for="c in lacking" :key="c.k">{{ c.n }} {{ c.label }}</span></p>
      <div class="eq">
        <span class="hint">{{ $t('Anlegen bei:') }}</span>
        <button v-for="h in active" :key="h" :disabled="busy" :style="{ '--hc': HEROES[h].color }" :title="deltaTitle(h)" @click="equipTo(h)">{{ HEROES[h].name.split(' ')[0] }} <small :class="{ up: deltaOf(h) > 0, down: deltaOf(h) < 0 }">{{ deltaText(h) }}</small></button>
        <span v-if="!active.length" class="hint">{{ $t('Du hast noch keinen eingesetzten Kommandanten.') }}</span>
      </div>
      <button class="salv" :disabled="busy" @click="salvage()">{{ confirmSalv ? $t('Wirklich zerlegen?') : $t('Zerlegen') }}: <template v-for="k in GEAR_MATS" :key="k"><template v-if="back && back[k]">{{ back[k] }} {{ $t(MAT_LABEL[k]) }} </template></template></button>
    </div>

    <button class="helpbtn" @click="helpOpen = !helpOpen">{{ helpOpen ? $t('Woher kommt die Beute? ▴') : $t('Woher kommt die Beute? ▾') }}</button>
    <div v-if="helpOpen" class="help">
      <p>{{ $t('Aus allen Quellen fällt Material in kleinen Mengen. Nach vielen Funden am selben Tag sinkt die Ausbeute, damit Vielspielen und Gelegenheitsspielen nah beieinander bleiben. Ausrüstung lässt sich nicht kaufen.') }}</p>
      <ul>
        <li v-for="s in SOURCES" :key="s"><b>{{ $t(SOURCE_LABEL[s]) }}</b>: {{ $t(`Schrott ${DROPS[s].schrott[0]}–${DROPS[s].schrott[1]}, Stück ${Math.round(DROPS[s].piece * 100)} %, Essenz ${Math.round(DROPS[s].essenz * 1000) / 10} %, Prisma ${Math.round(DROPS[s].prisma * 1000) / 10} %`) }}</li>
      </ul>
      <p class="hint">{{ $t('Grau bis Blau fallen als Stücke. Lila, Gold und Rot erreichst du nur durch Schmieden. Rot dauert etwa ein Jahr.') }}</p>
    </div>
  </div>
</template>

<style scoped>
.gl { display: grid; gap: 8px; padding: 10px; border-radius: 14px; background: linear-gradient(160deg, rgba(28,36,78,0.5), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.14); }
.mats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.m { display: grid; justify-items: center; padding: 5px 3px; border-radius: 9px; background: rgba(4,6,18,0.5); font-size: 10.5px; color: var(--muted); text-align: center; line-height: 1.25; }
.m b { font-size: 15px; font-family: var(--display); color: #fff; }
.m.schrott b { color: #c9d3ea; } .m.kern b { color: var(--cyan); } .m.essenz b { color: var(--mint); } .m.prisma b { color: var(--gold); }
.cap { margin: 0; font-size: 11.5px; color: var(--muted); display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.fullwarn { margin: 0; font-size: 11.5px; color: #ffd9a0; }
.lowbtn.danger { border-color: #ff6a6a !important; color: #ffb0b0 !important; }
.lowbtn { padding: 2px 9px !important; border-radius: 999px !important; font-size: 11px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 6px; justify-items: center; }
.newtag { padding: 1px 8px; border-radius: 999px; font-size: 10.5px; color: var(--mint); border: 1px solid rgba(125,255,176,0.45); background: rgba(125,255,176,0.12); }
.miss { color: var(--red); display: flex; flex-wrap: wrap; gap: 2px 9px; }
.eq small { margin-left: 3px; font-size: 10.5px; color: var(--muted); } .eq small.up { color: var(--mint); } .eq small.down { color: var(--red); }
.cell { position: relative; padding: 3px !important; border-radius: 12px !important; background: transparent !important; border: 1px solid transparent !important; }
.empty, .hint { margin: 0; font-size: 11.5px; color: var(--muted); line-height: 1.45; }
.detail { display: grid; gap: 6px; padding: 8px 10px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--tc) 45%, transparent); background: linear-gradient(160deg, color-mix(in srgb, var(--tc) 10%, transparent), rgba(8,11,28,0.6)); }
.detail p { margin: 0; }
.dh { font-size: 12px; } .rar { color: var(--tc); font-weight: 700; } .v { color: var(--mint); }
.act { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cl { display: flex; flex-wrap: wrap; gap: 2px 9px; font-size: 11.5px; flex: 1 1 140px; color: var(--gold); }
.cl .no { color: var(--red); opacity: 0.85; }
.act button, .eq button { padding: 6px 10px; border-radius: 10px; font-size: 12px; }
.eq { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.eq button { border-color: color-mix(in srgb, var(--hc) 55%, transparent); }
.salv { justify-self: start; padding: 4px 10px !important; border-radius: 999px !important; font-size: 11px; }
.helpbtn { justify-self: start; padding: 3px 10px !important; border-radius: 999px !important; font-size: 11.5px; }
.help { display: grid; gap: 4px; font-size: 11.5px; color: #c8d0ec; line-height: 1.45; }
.help p { margin: 0; } .help ul { margin: 0; padding-left: 16px; display: grid; gap: 2px; }
.cell.new::after { content: ''; position: absolute; top: 2px; right: 2px; width: 9px; height: 9px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 8px var(--mint); }
@media (max-width: 420px) { .mats { grid-template-columns: repeat(2, 1fr); } .grid { grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); } }
</style>
