<script setup lang="ts">
import { computed, ref } from 'vue'
import { MENTOR_WINDOW_MS, MENTOR_MIN_HERZ, MENTOR_MAX, MENTOR_STEPS, MENTEE_GIFT, type MenteeInfo } from '../shared/mentor'
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt, fmtDur } from '../format'
import { GraduationCap, X } from 'lucide-vue-next'

const props = defineProps<{
  myName: string; herz: number; now: number
  joinedAt?: number; mentorName?: string | null; mentees?: Record<string, MenteeInfo>
}>()
const emit = defineEmits<{ close: [] }>()
const name = ref('')
const busy = ref(false)
const error = ref('')
const chosen = ref<string | null>(props.mentorName ?? null)
const windowLeft = computed(() => props.joinedAt ? props.joinedAt + MENTOR_WINDOW_MS - props.now : 0)
const canChoose = computed(() => !chosen.value && windowLeft.value > 0)
const list = computed(() => Object.entries(props.mentees ?? {}).map(([uid, m]) => ({ uid, ...m })))
async function choose() {
  busy.value = true; error.value = ''
  try {
    await api.setMentor({ name: name.value })
    chosen.value = name.value
    toast('🎓 Mentor gewählt', `${name.value} begleitet dich. Startgeschenk: +${MENTEE_GIFT.chronit} Chronit und Rohstoffe.`, 'epic', 5000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const link = computed(() => `${location.origin}/?mentor=${encodeURIComponent(props.myName)}`)
const copied = ref(false)
async function copy() { try { await navigator.clipboard.writeText(link.value); copied.value = true; setTimeout(() => { copied.value = false }, 1500) } catch { /* Kopieren nicht erlaubt */ } }
async function claim() {
  busy.value = true; error.value = ''
  try {
    const r = await api.claimMentor()
    toast('🎓 Mentor-Belohnung', `+${r.data.chronit} Chronit · +${fmt(r.data.res)} Erz und mehr`, 'epic', 5000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal">
      <button class="close" title="Schließen" @click="emit('close')"><X :size="18" /></button>
      <h2><GraduationCap :size="18" /> Mentoren</h2>
      <p class="lead">Erfahrene Kommandanten begleiten Neulinge. Wächst der Schützling, bekommt der Mentor Chronit und Rohstoffe –
        für Kolossherz {{ MENTOR_STEPS.map((s) => s.herz).join(', ') }} des Schützlings.</p>

      <section>
        <h3>Dein Mentor</h3>
        <p v-if="chosen">🎓 <b>{{ chosen }}</b> begleitet dich.</p>
        <template v-else-if="canChoose">
          <p class="small">Noch {{ windowLeft > 86400000 ? `${Math.floor(windowLeft / 86400000)} Tage` : fmtDur(windowLeft) }} Zeit. Gib den Spielernamen ein (Mentor braucht Kolossherz {{ MENTOR_MIN_HERZ }}). Du bekommst sofort +{{ MENTEE_GIFT.chronit }} Chronit und Rohstoffe.</p>
          <div class="row"><input v-model.trim="name" maxlength="20" placeholder="Spielername" /><button :disabled="busy || name.length < 3" @click="choose">Wählen</button></div>
        </template>
        <p v-else class="small">Einen Mentor wählt man in den ersten 7 Tagen nach dem Start.</p>
      </section>

      <section>
        <h3>Deine Schützlinge <span>{{ list.length }}/{{ MENTOR_MAX }}</span></h3>
        <p v-if="herz < MENTOR_MIN_HERZ" class="small">Ab Kolossherz {{ MENTOR_MIN_HERZ }} kannst du Mentor werden.</p>
        <template v-else>
          <p class="small">Neue Spieler tragen beim Start deinen Namen <b>{{ myName }}</b> ein – oder sie öffnen deinen Einladungslink:</p>
          <div class="row"><input :value="link" readonly @focus="($event.target as HTMLInputElement).select()" /><button @click="copy">{{ copied ? '✓' : 'Kopieren' }}</button></div>
        </template>
        <ul v-if="list.length">
          <li v-for="m in list" :key="m.uid">{{ m.name }} <span>{{ m.paid }}/{{ MENTOR_STEPS.length }} Meilensteine</span></li>
        </ul>
        <button v-if="list.length" class="claim" :disabled="busy" @click="claim">🎓 Fällige Belohnungen abholen</button>
      </section>
      <p v-if="error" class="err">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); }
.modal { position: relative; width: min(460px, calc(100vw - 20px)); max-height: calc(100vh - 40px); overflow-y: auto; padding: 16px 18px; border-radius: 20px;
  background: linear-gradient(160deg, rgba(20,26,60,0.85), rgba(8,11,28,0.92)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid rgba(150,180,255,0.25); box-shadow: 0 18px 50px rgba(0,0,0,0.45); display: grid; gap: 10px; }
h2 { margin: 0; display: flex; align-items: center; gap: 8px; font-family: var(--display); color: var(--mint); }
h3 { margin: 0 0 4px; font-size: 13px; display: flex; justify-content: space-between; } h3 span { color: var(--muted); font-weight: 400; }
.lead, .small { margin: 0; font-size: 12.5px; color: var(--muted); }
section { padding: 10px; border-radius: 14px; border: 1px solid rgba(150,180,255,0.18); background: rgba(20,26,60,0.4); }
section p { margin: 0 0 6px; font-size: 13px; }
.row { display: flex; gap: 6px; } .row input { flex: 1; min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 6px; }
ul { margin: 6px 0; padding-left: 18px; font-size: 13px; } li span { float: right; color: var(--muted); font-size: 11px; }
.claim { width: 100%; }
.close { position: absolute; top: 10px; right: 10px; border: none !important; background: none !important; box-shadow: none !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
