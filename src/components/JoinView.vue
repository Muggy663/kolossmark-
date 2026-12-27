<script setup lang="ts">
import HeroBackdrop from './HeroBackdrop.vue'
import { ref } from 'vue'
import { signOut } from 'firebase/auth'
import { api, auth, errMsg } from '../firebase'
import { toast } from '../toast'
import LegalLinks from './LegalLinks.vue'
import { invitedBy, inviteSource, clearInvite } from '../invite'

const name = ref('')
const colossusName = ref('')
// Einladungslink: ?mentor=Name trägt den Mentor schon ein
const mentor = ref(new URLSearchParams(location.search).get('mentor')?.slice(0, 20) || invitedBy())
const error = ref('')
const busy = ref(false)

async function join() {
  error.value = ''; busy.value = true
  try {
    const source = inviteSource()
    await api.joinWorld({ name: name.value.trim(), colossusName: colossusName.value.trim(), ...(source ? { source } : {}) })
    // Mentor ist freiwillig – ein Fehler hier soll den Start nicht verhindern
    if (mentor.value.trim()) await api.setMentor({ name: mentor.value.trim() })
      .then(() => toast('🎓 Willkommen in Seraph-7', `${mentor.value.trim()} begleitet dich als Mentor. Dein Startgeschenk liegt schon bereit.`, 'epic', 7000))
      .catch((e) => toast('🎓 Mentor nicht eingetragen', `${errMsg(e)} Du kannst ihn später im Menü unter „Mentoren“ wählen.`, 'info', 7000))
    clearInvite()
  }
  catch (e) { error.value = errMsg(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="screen">
    <HeroBackdrop />
    <form class="card" @submit.prevent="join">
      <h1>{{ $t('System Seraph-7') }}</h1>
      <p class="tag">{{ $t('Ein junger Sternenkoloss wartet auf seinen Kommandanten. Wähle deinen Namen und taufe ihn.') }}</p>
      <input v-model="name" :placeholder="$t('Dein Kommandantenname')" :aria-label="$t('Dein Kommandantenname')" minlength="3" maxlength="20" required autocomplete="nickname" enterkeyhint="next" autofocus spellcheck="false" />
      <input v-model="colossusName" :placeholder="$t('Name deines Kolosses')" :aria-label="$t('Name deines Kolosses')" minlength="3" maxlength="20" required autocomplete="off" enterkeyhint="next" />
      <input v-model="mentor" :placeholder="$t('Mentor (optional, Spielername)')" :aria-label="$t('Mentor (optional, Spielername)')" maxlength="20" autocomplete="off" enterkeyhint="go" />
      <p class="hint">{{ $t('Beide Namen: 3 bis 20 Zeichen, für alle Spieler sichtbar. Einen Mentor kannst du auch später noch wählen.') }}</p>
      <p v-if="mentor.trim()" class="hint ok">{{ $tr(`Mentor: ${mentor.trim()}. Ihr bekommt beide ein Startgeschenk.`) }}</p>
      <p v-if="name.trim().length > 0 && name.trim().length < 3" class="hint warn" role="status">{{ $t('Dein Kommandantenname braucht mindestens 3 Zeichen.') }}</p>
      <p v-else-if="colossusName.trim().length > 0 && colossusName.trim().length < 3" class="hint warn" role="status">{{ $t('Der Name deines Kolosses braucht mindestens 3 Zeichen.') }}</p>
      <button type="submit" :disabled="busy || name.trim().length < 3 || colossusName.trim().length < 3">{{ busy ? $t('Wird erweckt …') : $t('Koloss erwecken') }}</button>
      <p class="lf"><LegalLinks /></p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <p class="links"><a href="#" @click.prevent="signOut(auth)">{{ $t('Abmelden') }}</a></p>
    </form>
  </div>
</template>

<style scoped>
.hint.ok { color: var(--mint); } .hint.warn { color: #ffb36a; }
.hint { margin: 0; font-size: 11.5px; line-height: 1.4; color: var(--muted); }
</style>
