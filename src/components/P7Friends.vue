<script setup lang="ts">
// Freundesliste: per Name oder Code hinzufügen, grobe Aktivität sehen, einmal täglich ein kleines Geschenk schicken.
import { computed, onMounted, ref } from 'vue'
import { Users, X, UserPlus, Gift, Copy, Check, Trash2, Clock } from 'lucide-vue-next'
import { useEscClose } from '../escClose'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { t } from '../i18n'
import { ACTIVITY_TEXT } from '../shared/p7friends'
import type { P7Friends } from '../p7types'

const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))
const data = ref<P7Friends | null>(null)
const q = ref('')
const busy = ref('')
const error = ref('')
const copied = ref(false)

async function load() {
  try { data.value = (await api.p7FriendsGet()).data } catch (e) { error.value = failMsg(e) }
}
onMounted(load)

async function run(key: string, f: () => Promise<void>) {
  if (busy.value) return
  busy.value = key; error.value = ''
  try { await f(); await load() } catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
const add = () => run('add', async () => {
  const r = (await api.p7FriendRequest({ q: q.value })).data
  q.value = ''
  toast(r.result === 'friends' ? '🤝 Ihr seid jetzt Freunde' : '📨 Anfrage geschickt', undefined, 'success')
})
const answer = (uid: string, accept: boolean) => run('r' + uid, async () => { await api.p7FriendRespond({ uid, accept }); if (accept) toast('🤝 Neuer Freund', undefined, 'success') })
const remove = (uid: string) => run('x' + uid, async () => { await api.p7FriendRemove({ uid }) })
const gift = (uid: string) => run('g' + uid, async () => {
  const r = (await api.p7FriendGift({ uid })).data
  toast('🎁 Geschenk geschickt', t(`${r.name} bekommt ${r.gift.erz} Erz, ${r.gift.kristall} Kristall und ${r.gift.plasma} Plasma.`), 'success')
})
async function copy() {
  if (!data.value) return
  try { await navigator.clipboard.writeText(data.value.code); copied.value = true; setTimeout(() => (copied.value = false), 1800) } catch { /* Kopieren nicht erlaubt */ }
}
const dot = (a: string) => (a === 'today' ? 'on' : a === 'week' ? 'mid' : 'off')
const sorted = computed(() => (data.value?.friends ?? []).slice().sort((a, b) => ['today', 'week', 'longer'].indexOf(a.activity) - ['today', 'week', 'longer'].indexOf(b.activity) || a.name.localeCompare(b.name)))
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal p7f" role="dialog" aria-modal="true" :aria-label="$t('Freunde')">
      <button class="close" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><Users :size="19" /> {{ $t('Freunde') }}</h2>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <template v-if="data">
        <div class="code">
          <span>{{ $t('Dein Freundescode') }}</span>
          <button class="chip" :title="$t('Code kopieren')" @click="copy"><b>{{ data.code }}</b><component :is="copied ? Check : Copy" :size="14" /></button>
        </div>
        <form class="add" @submit.prevent="add">
          <input v-model="q" :placeholder="$t('Name oder Code')" maxlength="60" autocomplete="off" :aria-label="$t('Name oder Code')" />
          <button class="primary" :disabled="!q.trim() || !!busy"><UserPlus :size="15" /> {{ $t('Anfrage') }}</button>
        </form>

        <section v-if="data.incoming.length">
          <h4>{{ $t('Anfragen an dich') }}</h4>
          <div v-for="r in data.incoming" :key="r.uid" class="row">
            <span class="nm">{{ r.name }}</span>
            <button class="primary" :disabled="!!busy" @click="answer(r.uid, true)">{{ $t('Annehmen') }}</button>
            <button :disabled="!!busy" @click="answer(r.uid, false)">{{ $t('Ablehnen') }}</button>
          </div>
        </section>

        <section>
          <h4>{{ $t('Deine Freunde') }} <small>{{ data.friends.length }}</small></h4>
          <p v-if="!data.friends.length" class="muted">{{ $t('Noch keine Freunde. Tausche deinen Code oder gib den Namen eines Spielers ein.') }}</p>
          <div v-for="f in sorted" :key="f.uid" class="row">
            <span :class="['dot', dot(f.activity)]" :title="$t(ACTIVITY_TEXT[f.activity])" />
            <span class="nm">{{ f.name }}<small>{{ $t(ACTIVITY_TEXT[f.activity]) }}</small></span>
            <button class="gift" :disabled="f.gifted || data.giftsLeft < 0 || !!busy" :title="f.gifted ? $t('Heute schon geschickt') : $t('Ein kleines Geschenk schicken')" @click="gift(f.uid)">
              <Gift :size="14" /> {{ f.gifted ? $t('Geschickt') : $t('Geschenk') }}
            </button>
            <button class="ghost" :disabled="!!busy" :title="$t('Freund entfernen')" :aria-label="$t('Freund entfernen')" @click="remove(f.uid)"><Trash2 :size="14" /></button>
          </div>
          <p v-if="data.friends.length" class="hint"><Gift :size="13" /> {{ $t(`Einmal am Tag je Freund: ${data.gift.erz} Erz, ${data.gift.kristall} Kristall, ${data.gift.plasma} Plasma. Pro Tag kommen höchstens ${data.giftMax} Geschenke an. Konten unter 3 Tagen können noch nichts schicken.`) }}</p>
          <p v-if="data.receivedToday.length" class="hint ok"><Gift :size="13" /> {{ $t(`Heute von: ${data.receivedToday.join(', ')}`) }}</p>
        </section>

        <section v-if="data.outgoing.length">
          <h4>{{ $t('Offene Anfragen von dir') }}</h4>
          <div v-for="r in data.outgoing" :key="r.uid" class="row">
            <Clock :size="14" class="wait" />
            <span class="nm">{{ r.name }}</span>
            <button class="ghost" :disabled="!!busy" @click="remove(r.uid)">{{ $t('Zurückziehen') }}</button>
          </div>
        </section>
        <p class="hint">{{ $t('Freunde können auch als Echo mit dir tauchen (ab 24 Stunden Freundschaft).') }}</p>
      </template>
      <p v-else-if="!error" class="muted">{{ $t('Lädt …') }}</p>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,4,14,0.62); backdrop-filter: blur(6px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(460px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 20px 18px 16px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,28,64,0.92), rgba(8,10,26,0.95)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6);
  animation: p7rise .35s cubic-bezier(.2,.8,.3,1); }
@keyframes p7rise { from { transform: translateY(14px); opacity: 0; } to { transform: none; opacity: 1; } }
.close { position: absolute; top: 10px; right: 10px; padding: 6px; border-radius: 10px; }
h2 { display: flex; align-items: center; gap: 8px; margin: 0 28px 10px 0; font-family: var(--display); font-size: 18px; color: var(--pink, #ff8fd8); }
h4 { display: flex; align-items: baseline; gap: 6px; margin: 14px 0 6px; font-family: var(--display); font-size: 13.5px; color: var(--cyan); }
h4 small { color: var(--muted); font: 600 11.5px var(--font); }
.code { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; color: var(--muted); }
.chip { display: inline-flex; align-items: center; gap: 7px; padding: 5px 10px; border-radius: 10px; letter-spacing: 1px; color: var(--gold); }
.add { display: flex; gap: 6px; margin-top: 10px; }
.add input { flex: 1; min-width: 0; }
.row { display: flex; align-items: center; gap: 7px; padding: 7px 9px; margin-bottom: 5px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,0.03); }
.nm { flex: 1; min-width: 0; display: grid; font-size: 13.5px; overflow-wrap: anywhere; }
.nm small { font-size: 11px; color: var(--muted); }
.dot { width: 9px; height: 9px; border-radius: 50%; flex: none; background: #556; }
.dot.on { background: var(--mint); box-shadow: 0 0 8px var(--mint); }
.dot.mid { background: var(--gold); }
.gift { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; font-size: 12.5px; }
.ghost { padding: 6px 8px; opacity: .8; }
.wait { color: var(--muted); flex: none; }
.muted { color: var(--muted); font-size: 13px; }
.hint { display: flex; gap: 6px; align-items: flex-start; margin: 6px 0 0; font-size: 11.5px; line-height: 1.45; color: var(--muted); }
.hint svg { flex: none; margin-top: 2px; }
.hint.ok { color: var(--mint); }
.err { margin: 6px 0; padding: 7px 10px; border-radius: 10px; font-size: 12.5px; color: #ffb4b4; background: rgba(255,80,80,0.1); border: 1px solid rgba(255,100,100,0.3); }
@media (max-height: 520px) { .modal { width: min(620px, 100%); padding: 12px 14px; } }
@media (prefers-reduced-motion: reduce) { .modal { animation: none; } }
</style>
