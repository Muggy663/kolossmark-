<script setup lang="ts">
// Neue Inhalte v0.103 (q7): Meilensteine der Anmeldeserie, Sternenfahrer-Händler, Walzeichen-Sammelbuch.
import { onMounted, ref } from 'vue'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt } from '../format'
import { t } from '../i18n'
type Info = Awaited<ReturnType<typeof api.getContent103q7>>['data']
const info = ref<Info | null>(null)
const busy = ref(false)
const error = ref('')
const open = ref(false)
async function load() {
  try { info.value = (await api.getContent103q7()).data } catch { info.value = null }
}
onMounted(load)
const ready = () => (info.value?.milestones ?? []).filter((m) => (info.value?.streak ?? 0) >= m.days && !info.value?.claimed.includes(m.days))
const nextMs = () => (info.value?.milestones ?? []).find((m) => !info.value?.claimed.includes(m.days) && (info.value?.streak ?? 0) < m.days)
const priceText = (o: Record<string, number>) => [o.erz ? fmt(o.erz) + ' ' + t('Erz') : '', o.kristall ? fmt(o.kristall) + ' ' + t('Kristall') : '', o.plasma ? fmt(o.plasma) + ' ' + t('Plasma') : '', o.chronit ? '⧗ ' + o.chronit : ''].filter(Boolean).join(' + ')
async function claim(days: number) {
  busy.value = true; error.value = ''
  try { await api.claimStreakMilestone({ days }); toast(t('📅 Serien-Meilenstein'), t(`${days} Tage in Folge: Belohnung abgeholt.`), 'epic', 5000); await load() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function buy(id: string) {
  busy.value = true; error.value = ''
  try { await api.buyTraderOffer({ id }); toast(t('🛸 Sternenfahrer-Händler'), t('Der Handel ist abgeschlossen.'), 'info', 4000); await load() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>
<template>
  <div v-if="info" class="q7">
    <button class="dh" :aria-expanded="open" @click="open = !open">{{ $t('🛸 Sternenfahrer und Serie') }} <span>{{ $t(`Serie: ${info.streak} Tage`) }}</span></button>
    <template v-if="open">
      <p v-if="nextMs()" class="hint">{{ $t(`Nächster Meilenstein: ${nextMs()!.days} Tage in Folge`) }}</p>
      <button v-for="m in ready()" :key="m.days" class="claim" :disabled="busy" @click="claim(m.days)">{{ $t(`📅 ${m.days} Tage: ${fmt(m.erz)} Erz, ${fmt(m.kristall)} Kristall, ⧗ ${m.chronit} abholen`) }}</button>
      <div class="dh2">{{ $t('Händler der Woche (ein Handel pro Woche, fairer Kurs)') }}</div>
      <div v-for="o in info.offers" :key="o.id" class="offer">
        <span>{{ $t(o.text) }}: {{ priceText(o.give) }} → {{ priceText(o.get) }}</span>
        <button class="show sm" :disabled="busy || !!info.bought" @click="buy(o.id)">{{ info.bought === o.id ? $t('Gekauft') : $t('Annehmen') }}</button>
      </div>
      <p class="hint">{{ $t(`Walzeichen-Sammelbuch: ${info.zeichenFound} von ${info.zeichenTotal} gefunden`) }}</p>
      <p v-if="error" class="err">{{ error }}</p>
    </template>
  </div>
</template>
<style scoped>
.q7 { margin: 8px 0; padding: 8px 9px; border-radius: 10px; border: 1px solid rgba(120,200,255,0.35); background: rgba(8,11,28,0.5); display: grid; gap: 4px; }
.dh { font-weight: 600; display: flex; justify-content: space-between; gap: 6px; background: none; border: 0; color: inherit; padding: 0; text-align: left; cursor: pointer; }
.dh span { font-weight: 400; font-size: 11px; color: var(--muted); }
.dh2 { font-size: 11.5px; color: var(--muted); }
.offer { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11.5px; }
.hint { margin: 0; font-size: 11px; color: var(--muted); }
.claim { width: 100%; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
