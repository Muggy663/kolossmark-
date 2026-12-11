<script setup lang="ts">
import HeroBackdrop from './HeroBackdrop.vue'
import { ref } from 'vue'
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, sendPasswordResetEmail,
} from 'firebase/auth'
import { auth, errMsg } from '../firebase'
import { APP_VERSION } from '../version'

const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const error = ref('')
const info = ref('')
const busy = ref(false)

async function run(fn: () => Promise<unknown>) {
  error.value = ''; info.value = ''; busy.value = true
  try { await fn() } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
const submit = () => run(() => mode.value === 'login'
  ? signInWithEmailAndPassword(auth, email.value, password.value)
  : createUserWithEmailAndPassword(auth, email.value, password.value))
const google = () => run(() => signInWithPopup(auth, new GoogleAuthProvider()))
const reset = () => run(async () => {
  await sendPasswordResetEmail(auth, email.value)
  info.value = 'E-Mail zum Zurücksetzen wurde gesendet.'
})
</script>

<template>
  <div class="screen">
    <HeroBackdrop />
    <form class="card" @submit.prevent="submit">
      <h1>KOLOSSMARK</h1>
      <p class="tag">Baue deine Stadt auf dem Rücken eines Sternenkolosses.</p>
      <p class="alpha">🧪 Alpha v{{ APP_VERSION }} · Community-Projekt in Entwicklung · Spielstände können zurückgesetzt werden</p>
      <input v-model="email" type="email" placeholder="E-Mail" autocomplete="email" required />
      <input v-model="password" type="password" placeholder="Passwort (mind. 6 Zeichen)"
        :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" minlength="6" required />
      <button type="submit" :disabled="busy">{{ mode === 'login' ? 'Anmelden' : 'Registrieren' }}</button>
      <button type="button" class="google" :disabled="busy" @click="google">Mit Google anmelden</button>
      <p v-if="error" class="err">{{ error }}</p>
      <p v-if="info" class="info">{{ info }}</p>
      <p class="links">
        <a href="#" @click.prevent="mode = mode === 'login' ? 'register' : 'login'">
          {{ mode === 'login' ? 'Neues Konto erstellen' : 'Ich habe schon ein Konto' }}
        </a>
        <a v-if="mode === 'login'" href="#" @click.prevent="reset">Passwort vergessen</a>
      </p>
    </form>
  </div>
</template>
