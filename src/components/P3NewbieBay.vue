<script setup lang="ts">
// v0.105 p3: „Neulingsbucht“, eine ruhige Einsteiger-Herde für 3 Tage. Ohne Herde: Beitritt per Tipp. In der Bucht: Hinweis, eine echte Herde zu suchen.
import { computed, ref } from 'vue'
import { Waves } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmtDur } from '../format'
import { t } from '../i18n'
import type { Herd } from '../shared/herds'
import { BAY_DAYS, BAY_MAX_HERZ } from '../shared/p3onboard'
const props = defineProps<{ herd: Herd | null; herz: number; now: number }>()
const KEY = 'km-p3-bay'
const stored = ref<{ until: number } | null>((() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } })())
const busy = ref(false)
const error = ref('')
const canJoin = computed(() => !props.herd && props.herz <= BAY_MAX_HERZ && !stored.value)
const inBay = computed(() => !!props.herd?.newbie)
const left = computed(() => stored.value ? stored.value.until - props.now : 0)
async function join() {
  busy.value = true; error.value = ''
  try {
    const r = await api.p3NewbieBay({ action: 'join' })
    stored.value = { until: r.data.until ?? Date.now() + BAY_DAYS * 86_400_000 }
    try { localStorage.setItem(KEY, JSON.stringify(stored.value)) } catch { /* privater Modus */ }
    toast('🐋 Willkommen in der Neulingsbucht', 'Im Chat triffst du andere Neulinge. Die Herdenhilfe verkürzt Bauzeiten.', 'epic', 6000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function leave() {
  if (!window.confirm(t('Die Neulingsbucht jetzt verlassen? Du kannst danach eine echte Herde suchen. Zurück in die Bucht geht es nicht.'))) return
  busy.value = true; error.value = ''
  try { await api.leaveHerd() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>
<template>
  <section v-if="canJoin" class="bay" :aria-label="$t('Neulingsbucht')">
    <h4><Waves :size="15" /> {{ $t('Neulingsbucht') }}</h4>
    <p>{{ $t(`Noch keine Herde? In der Neulingsbucht triffst du ${BAY_DAYS} Tage lang andere Neulinge: Chat, Herdenhilfe, ruhiger Start. Danach suchst du dir eine echte Herde.`) }}</p>
    <button type="button" class="go" :disabled="busy" @click="join">{{ $t(`Für ${BAY_DAYS} Tage beitreten`) }}</button>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </section>
  <section v-else-if="inBay" class="bay" :aria-label="$t('Neulingsbucht')">
    <h4><Waves :size="15" /> {{ $t('Du bist in der Neulingsbucht') }}</h4>
    <p v-if="left > 0">{{ $t(`Noch ${fmtDur(left)}. Danach verlässt du die Bucht automatisch beim nächsten Start.`) }}</p>
    <p v-else>{{ $t('Die Zeit in der Bucht ist um. Such dir jetzt eine echte Herde. Dort warten Wochenziel, Projekte und Verbündete.') }}</p>
    <p class="small">{{ $t('Wochenziel, Herdenschatz und Rangliste gibt es nur in echten Herden.') }}</p>
    <button type="button" :disabled="busy" @click="leave">{{ $t('Echte Herde suchen') }}</button>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </section>
</template>
<style scoped>
.bay { margin: 0 0 10px; padding: 10px 12px; border-radius: 14px; border: 1px solid rgba(127,227,255,0.3); background: linear-gradient(160deg, rgba(40,90,120,0.28), rgba(20,26,60,0.4)); display: grid; gap: 6px; }
h4 { margin: 0; display: flex; align-items: center; gap: 6px; color: var(--cyan); font-family: var(--display); font-size: 14px; }
p { margin: 0; font-size: 12.5px; color: var(--muted); line-height: 1.45; }
.small { font-size: 11.5px; }
.go { color: #04140b !important; border: 0 !important; background: linear-gradient(100deg, #7fe3ff, #7dffb0) !important; font-weight: 600; }
button { min-height: 40px; border-radius: 12px !important; }
.err { color: #ff8a8a; }
</style>
