<script setup lang="ts">
import HeroBackdrop from './HeroBackdrop.vue'
import { ref } from 'vue'
import { signOut } from 'firebase/auth'
import { api, auth, errMsg } from '../firebase'

const name = ref('')
const colossusName = ref('')
const error = ref('')
const busy = ref(false)

async function join() {
  error.value = ''; busy.value = true
  try { await api.joinWorld({ name: name.value.trim(), colossusName: colossusName.value.trim() }) }
  catch (e) { error.value = errMsg(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="screen">
    <HeroBackdrop />
    <form class="card" @submit.prevent="join">
      <h1>System Seraph-7</h1>
      <p class="tag">Ein junger Sternenkoloss wartet auf seinen Kommandanten. Wähle deinen Namen und taufe ihn.</p>
      <input v-model="name" placeholder="Dein Kommandantenname" minlength="3" maxlength="20" required />
      <input v-model="colossusName" placeholder="Name deines Kolosses" minlength="3" maxlength="20" required />
      <button type="submit" :disabled="busy">Koloss erwecken</button>
      <p v-if="error" class="err">{{ error }}</p>
      <p class="links"><a href="#" @click.prevent="signOut(auth)">Abmelden</a></p>
    </form>
  </div>
</template>
