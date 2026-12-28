<script setup lang="ts">
import { computed, ref } from 'vue'
import { MENTOR_WINDOW_MS, MENTOR_MIN_HERZ, MENTOR_MAX, MENTOR_STEPS, MENTEE_GIFT, type MenteeInfo } from '../shared/mentor'
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt, fmtDur } from '../format'
import { GraduationCap, X, UserPlus, Share2, Copy } from 'lucide-vue-next'
import { inviteLink, copyText } from '../invite'
import { t } from '../i18n'
import { useEscClose } from '../escClose'
import P3MentorSuggest from './P3MentorSuggest.vue'

const props = defineProps<{
  myName: string; herz: number; now: number
  joinedAt?: number; mentorName?: string | null; mentees?: Record<string, MenteeInfo>
}>()
const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))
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
const link = computed(() => inviteLink(props.myName))
const shareText = computed(() => t(`Spiel mit mir Kolossmark: Wir bauen Städte auf dem Rücken von Sternenwalen. Kostenlos und ohne Pay-to-Win. Mit meinem Link bekommst du +${MENTEE_GIFT.chronit} Chronit zum Start.`))
const copied = ref(false)
async function copy() { if (await copyText(`${shareText.value} ${link.value}`)) { copied.value = true; setTimeout(() => { copied.value = false }, 1800) } else { error.value = t('Kopieren nicht möglich. Markiere den Link und kopiere ihn von Hand.') } }
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
async function share() { try { await navigator.share({ title: 'Kolossmark', text: shareText.value, url: link.value }) } catch (e) { if ((e as { name?: string })?.name !== 'AbortError') void copy() } }
const selectAll = (e: Event) => (e.target as HTMLInputElement).select()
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
    <div class="modal" role="dialog" aria-modal="true" :aria-label="$t('Freunde einladen')">
      <button class="close" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><UserPlus :size="18" /> {{ $t('Freunde einladen') }}</h2>
      <section class="invite">
        <template v-if="herz >= MENTOR_MIN_HERZ">
          <p v-html="$tr(`Schick deinen Link an Freunde. Wer darüber startet, bekommt sofort <b>+${MENTEE_GIFT.chronit} Chronit</b> und ein Rohstoffpaket, und du wirst sein Mentor.`)" />
          <p>{{ $t('Du bekommst') }} <b v-for="(st, i) in MENTOR_STEPS" :key="st.herz">{{ i ? ' ' + $t('und') + ' ' : '' }}{{ $t(`${st.chronit} Chronit, wenn er Kolossherz ${st.herz} erreicht`) }}</b>, {{ $t('dazu Rohstoffe.') }}</p>
          <ol class="steps">
            <li>{{ $t('Schick den Link oder den Text an einen Freund.') }}</li>
            <li>{{ $t('Er startet darüber und hat dich sofort als Mentor.') }}</li>
            <li>{{ $t('Erreicht er die Meilensteine, holst du unten deine Belohnung ab.') }}</li>
          </ol>
          <div class="row"><input :value="link" readonly :aria-label="$t('Dein Einladungslink')" @focus="selectAll" /></div>
          <div class="acts">
            <button v-if="canShare" class="go" @click="share"><Share2 :size="15" /> {{ $t('Teilen') }}</button>
            <button :class="canShare ? 'ghost' : 'go'" aria-live="polite" @click="copy"><Copy :size="15" /> {{ copied ? $t('Kopiert ✓') : $t('Text und Link kopieren') }}</button>
          </div>
          <p class="small" v-html="$tr(`Höchstens ${MENTOR_MAX} Schützlinge. Neue Spieler können deinen Namen <b>${myName}</b> auch beim Start von Hand eintragen.`)" />
        </template>
        <p v-else class="small">{{ $t(`Ab Kolossherz ${MENTOR_MIN_HERZ} kannst du Freunde einladen und ihr Mentor werden. Bis dahin kannst du selbst einen Mentor wählen.`) }}</p>
      </section>

      <section>
        <h3>{{ $t('Dein Mentor') }}</h3>
        <p v-if="chosen" v-html="$tr(`🎓 <b>${chosen}</b> begleitet dich.`)" />
        <template v-else-if="canChoose">
          <p class="small">{{ windowLeft > 86400000 ? $t(`Noch ${Math.floor(windowLeft / 86400000)} Tage Zeit. Gib den Spielernamen ein (Mentor braucht Kolossherz ${MENTOR_MIN_HERZ}). Du bekommst sofort +${MENTEE_GIFT.chronit} Chronit und Rohstoffe.`) : $t(`Noch ${fmtDur(windowLeft)} Zeit. Gib den Spielernamen ein (Mentor braucht Kolossherz ${MENTOR_MIN_HERZ}). Du bekommst sofort +${MENTEE_GIFT.chronit} Chronit und Rohstoffe.`) }}</p>
          <P3MentorSuggest v-if="herz <= 5" :busy="busy" @pick="(n) => { name = n; choose() }" />
          <div class="row"><input v-model.trim="name" maxlength="20" :placeholder="$t('Spielername')" :aria-label="$t('Spielername')" autocomplete="off" @keydown.enter.prevent="name.length >= 3 && !busy && choose()" /><button :disabled="busy || name.length < 3" @click="choose">{{ $t('Wählen') }}</button></div>
        </template>
        <p v-else class="small">{{ $t('Einen Mentor wählt man in den ersten 7 Tagen nach dem Start.') }}</p>
      </section>

      <section>
        <h3><span class="t"><GraduationCap :size="14" /> {{ $t('Deine Schützlinge') }}</span> <span>{{ list.length }}/{{ MENTOR_MAX }}</span></h3>
        <p v-if="!list.length" class="small">{{ $t(`Noch niemand. Wächst ein Schützling, bekommst du Chronit und Rohstoffe für Kolossherz ${MENTOR_STEPS.map((s) => s.herz).join(` ${$t('und')} `)}.`) }}</p>
        <ul v-if="list.length">
          <li v-for="m in list" :key="m.uid">{{ m.name }} <span>{{ $t(`${m.paid}/${MENTOR_STEPS.length} Meilensteine`) }}</span></li>
        </ul>
        <button v-if="list.length" class="claim" :disabled="busy" @click="claim">{{ $t('🎓 Fällige Belohnungen abholen') }}</button>
      </section>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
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
.invite { border-color: rgba(125,255,176,0.35); background: linear-gradient(160deg, rgba(30,90,60,0.28), rgba(20,26,60,0.4)); }
.invite b { color: var(--mint); }
.steps { margin: 0 0 8px; padding-left: 18px; font-size: 12.5px; color: var(--muted); display: grid; gap: 2px; }
.steps li { float: none; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 6px; }
.acts button { flex: 1 1 140px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 12px !important; border-radius: 12px !important; font-weight: 600; }
.acts .go { color: #04140b !important; border: none !important; background: linear-gradient(100deg, #7dffb0, #7fe3ff) !important; }
h3 .t { display: inline-flex; align-items: center; gap: 6px; color: var(--text); }
.close { position: absolute; top: 10px; right: 10px; border: none !important; background: none !important; box-shadow: none !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
