<script setup lang="ts">
// Bestiarium (v0.105 p5): alle Gegner mit Bild, Abwehr, Schwächen aus den echten Einheitenwerten und Fundorten. „Entdeckt“ ergibt sich aus dem Spielstand.
import { computed, onMounted, ref } from 'vue'
import { Skull, Lock, Swords } from 'lucide-vue-next'
import type { QuestContext } from '../shared/quests'
import { bestiary, beastImage, BEAST_GROUPS, classLabel, type Beast, type BeastGroup } from '../shared/p5lore'
import { UNITS, UNIT_KEYS } from '../shared/units'
import { loadEnemyImages } from '../p5media'
import { intlLocale } from '../i18n'
import PortraitImg from './PortraitImg.vue'
import { guardianImage } from '../k6tower'
const GUARD_FLOORS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]
const props = defineProps<{ ctx?: QuestContext | null }>()
const manifest = ref<Record<string, string> | null>(null)
onMounted(() => { void loadEnemyImages().then((m) => { manifest.value = m }) })
const group = ref<BeastGroup | 'alle'>('alle')
const openKey = ref<string | null>(null)
const all = bestiary()
const rows = computed(() => all.filter((b) => group.value === 'alle' || b.group === group.value).map((b) => ({ b, seen: !!props.ctx && b.seen(props.ctx), img: beastImage(b, manifest.value) })))
const seenCount = computed(() => props.ctx ? all.filter((b) => b.seen(props.ctx!)).length : 0)
const num = (n: number) => n.toLocaleString(intlLocale())
const armyList = (b: Beast) => UNIT_KEYS.filter((k) => (b.army?.[k] ?? 0) > 0).map((k) => ({ k, n: b.army![k]!, name: UNITS[k].name }))
</script>
<template>
  <div class="bs">
    <p class="lead">{{ $t(`${seenCount} von ${all.length} Gegnern entdeckt`) }}</p>
    <div class="chips">
      <button :class="{ on: group === 'alle' }" @click="group = 'alle'">{{ $t('Alle') }}</button>
      <button v-for="g in BEAST_GROUPS" :key="g.id" :class="{ on: group === g.id }" @click="group = g.id">{{ $t(g.name) }}</button>
    </div>
    <ul class="grid">
      <li v-for="r in rows" :key="r.b.key" :class="{ seen: r.seen, open: openKey === r.b.key }">
        <button class="card" @click="openKey = openKey === r.b.key ? null : r.b.key">
          <span class="im"><Skull :size="22" class="ph" /><PortraitImg v-if="r.img" class="pi" :class="{ dim: !r.seen }" :src="r.img" :name="r.seen ? r.b.name : '???'" :size="64" /></span>
          <span class="tx"><b>{{ r.seen ? $t(r.b.name) : '???' }}</b><small>{{ r.seen ? $t(r.b.where) : $t(r.b.how) }}</small></span>
          <Lock v-if="!r.seen" :size="13" class="lk" />
        </button>
        <div v-if="openKey === r.b.key && r.seen" class="det">
          <p class="bl">{{ $t(r.b.blurb) }}</p>
          <p v-if="r.b.key === 'turmwaechter'" class="k6gs"><img v-for="f in GUARD_FLOORS" :key="f" :src="guardianImage(f)" :alt="$t(`Etage ${f}`)" :title="$t(`Etage ${f}`)" width="48" height="48" loading="lazy" /></p>
          <p class="wh"><Swords :size="12" /> {{ $t(r.b.where) }}</p>
          <p v-if="r.b.weak" class="wk">{{ $t(`${r.b.weak.pct} % der Hülle sind ${classLabel(r.b.weak.cls)}.`) }}
            <template v-if="r.b.weak.counters.length"> {{ $t('Stark dagegen:') }} {{ r.b.weak.counters.map((k) => $t(UNITS[k].name)).join(', ') }}.</template></p>
          <p v-if="armyList(r.b).length" class="ar"><span v-for="a in armyList(r.b)" :key="a.k">{{ num(a.n) }}× {{ $t(a.name) }}</span></p>
        </div>
      </li>
    </ul>
  </div>
</template>
<style scoped>
.lead { margin: 0 0 8px; font-size: 12.5px; color: var(--muted); }
.chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 9px; } .chips button { padding: 4px 11px !important; font-size: 11.5px; opacity: .7; } .chips button.on { opacity: 1; border-color: rgba(201,182,255,0.6) !important; }
.grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.grid li { border-radius: 14px; border: 1px solid rgba(150,180,255,0.16); background: rgba(20,26,60,0.4); overflow: hidden; } .grid li.seen { border-color: rgba(255,138,138,0.28); }
.card { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 10px; text-align: left; background: none !important; border: none !important; box-shadow: none !important; color: var(--text); }
.im { position: relative; flex: none; width: 64px; height: 64px; display: grid; place-items: center; border-radius: 12px; background: rgba(0,0,0,0.3); overflow: hidden; }
.ph { color: var(--muted); } .im .pi { position: absolute; inset: 0; width: 100%; height: 100%; } .im .pi.dim { filter: brightness(0) contrast(0.5); opacity: .55; }
.tx { display: grid; flex: 1; min-width: 0; } .tx b { font-family: var(--display); font-size: 13px; } .tx small { font-size: 11px; color: var(--muted); line-height: 1.35; }
.lk { color: var(--muted); }
.det { padding: 2px 12px 10px; display: grid; gap: 5px; font-size: 12px; line-height: 1.5; } .det p { margin: 0; }
.bl { color: #dcd6f5; font-style: italic; } .wh { display: flex; align-items: center; gap: 5px; color: var(--cyan, #7fe3ff); }
.wk { padding: 5px 8px; border-radius: 9px; color: #ffe6a8; background: rgba(255,215,106,0.08); border: 1px solid rgba(255,215,106,0.28); }
.k6gs { display: flex; flex-wrap: wrap; gap: 5px; } .k6gs img { width: 48px; height: 48px; border-radius: 9px; object-fit: cover; border: 1px solid rgba(255,90,190,0.35); }
.ar { display: flex; flex-wrap: wrap; gap: 3px 10px; font-size: 11.5px; color: var(--muted); }
</style>
