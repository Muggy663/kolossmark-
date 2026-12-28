<script setup lang="ts">
// Konto: Daten herunterladen und Konto löschen.
import { ref } from 'vue'
import { signOut } from 'firebase/auth'
import { Download, Trash2, X } from 'lucide-vue-next'
import { api, auth, failMsg } from '../firebase'
import LegalLinks from './LegalLinks.vue'
import { t } from '../i18n'
import { notifyOn, notifyPrefs, notifySupported, setNotifyType, type NotifyType } from '../notify'
import { useEscClose } from '../escClose'

const emit = defineEmits<{ close: [] }>()
useEscClose(() => { if (!busy.value) emit('close') })
const busy = ref(false)
const error = ref('')
const info = ref('')
const confirmWord = ref('')
const askDelete = ref(false)

async function download() {
  busy.value = true; error.value = ''; info.value = ''
  try {
    const data = (await api.exportMyData()).data
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'kolossmark-meine-daten-' + new Date().toISOString().slice(0, 10) + '.json'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    info.value = t('Die Datei wurde heruntergeladen.') + ' (' + Math.max(1, Math.round(blob.size / 1024)) + ' KB)'
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const storagePref = ref(localStorage.getItem('km-notify-storage') !== '0')
async function onStoragePref(e: Event) {
  const on = (e.target as HTMLInputElement).checked
  storagePref.value = on
  try { await api.p9PushPref({ storage: on }); localStorage.setItem('km-notify-storage', on ? '1' : '0') } catch (err) { storagePref.value = !on; error.value = failMsg(err) }
}
function onPref(k: NotifyType, e: Event) { setNotifyType(k, (e.target as HTMLInputElement).checked) }
async function remove() {
  busy.value = true; error.value = ''
  try {
    await api.deleteMyAccount({ confirm: confirmWord.value })
    await signOut(auth).catch(() => {})
    emit('close')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="acc-back" @click.self="emit('close')">
    <div class="acc" role="dialog" aria-modal="true" :aria-label="$t('Konto')">
      <button type="button" class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h3>{{ $t('Konto und Datenschutz') }}</h3>
      <p class="mail">{{ $t(`Angemeldet als ${auth.currentUser?.email ?? $t('Google-Konto')}`) }}</p>
      <button type="button" class="act" :disabled="busy" @click="download"><Download :size="16" /> {{ $t('Meine Daten herunterladen') }}</button>
      <p class="small">{{ $t('Alles, was zu deinem Konto gespeichert ist, als Datei (JSON).') }}</p>
      <p class="small">{{ $t('Die Datei wird nur auf dein Gerät geladen und enthält persönliche Daten. Bewahre sie sicher auf.') }}</p>
      <fieldset v-if="notifySupported" class="nprefs">
        <legend>{{ $t('Welche Meldungen willst du?') }}</legend>
        <label><input type="checkbox" :checked="notifyPrefs.build" @change="onPref('build', $event)" /> {{ $t('Bau, Forschung und Zucht fertig') }}</label>
        <label><input type="checkbox" :checked="notifyPrefs.fleet" @change="onPref('fleet', $event)" /> {{ $t('Flotte am Ziel oder zurück') }}</label>
        <label><input type="checkbox" :checked="notifyPrefs.attack" @change="onPref('attack', $event)" /> {{ $t('Angriff im Anflug') }}</label>
        <label><input type="checkbox" :checked="storagePref" @change="onStoragePref" /> {{ $t('Lager bald voll') }}</label>
        <small>{{ notifyOn ? $t('Gilt nur auf diesem Gerät.') : $t('Benachrichtigungen sind aus. Schalte sie im Menü ein.') }}</small>
      </fieldset>
      <template v-if="!askDelete">
        <button type="button" class="act danger" :disabled="busy" @click="askDelete = true"><Trash2 :size="16" /> {{ $t('Konto löschen') }}</button>
      </template>
      <div v-else class="del">
        <p class="tip">{{ $t('Tipp: Lade vorher deine Daten herunter. Danach gibt es sie nicht mehr.') }}</p>
        <p v-html="$tr('Dein Koloss, dein Spielstand und dein Name werden <b>endgültig</b> gelöscht. Das lässt sich nicht rückgängig machen. Tippe zur Bestätigung <b>LÖSCHEN</b>:')" />
        <input v-model="confirmWord" type="text" placeholder="LÖSCHEN" autocomplete="off" autocapitalize="characters" spellcheck="false" :aria-label="$t('Zur Bestätigung LÖSCHEN eintippen')" @keydown.enter.prevent="!busy && confirmWord.trim().toUpperCase() === 'LÖSCHEN' && remove()" />
        <div class="row"><button type="button" :disabled="busy" @click="askDelete = false; confirmWord = ''">{{ $t('Abbrechen') }}</button>
          <button type="button" class="danger" :disabled="busy || confirmWord.trim().toUpperCase() !== 'LÖSCHEN'" @click="remove">{{ $t('Endgültig löschen') }}</button></div>
      </div>
      <p v-if="info" class="ok" role="status">{{ info }}</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <p class="links"><LegalLinks /></p>
    </div>
  </div>
</template>

<style scoped>
.acc-back { position: fixed; inset: 0; z-index: 300; background: rgba(2,3,10,0.7); backdrop-filter: blur(6px); display: grid; place-items: center; padding: 12px; }
.acc { position: relative; width: min(420px, 100%); padding: 18px; border-radius: 18px; border: 1px solid var(--line); display: flex; flex-direction: column; gap: 8px; max-height: 100%; overflow-y: auto; box-sizing: border-box;
  background: linear-gradient(160deg, rgba(20,26,60,0.94), rgba(8,11,28,0.97)); box-shadow: 0 18px 50px rgba(0,0,0,.5); color: var(--text); font: 14px var(--font); }
h3 { margin: 0; font-family: var(--display); font-size: 18px; }
.x { position: absolute; top: 10px; right: 10px; padding: 5px 7px; border-radius: 10px; }
.mail, .small { margin: 0; font-size: 12px; opacity: 0.7; }
.act { display: flex; gap: 8px; align-items: center; justify-content: center; padding: 9px 12px; border-radius: 12px; }
.danger { border-color: rgba(255,110,110,0.55); color: #ffb0b0; }
.del .tip { color: var(--gold, #ffd76a); font-size: 12px; }
.del { display: grid; gap: 8px; } .del p { margin: 0; font-size: 13px; }
.del input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 7px 9px; }
.nprefs { margin: 4px 0; padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; display: grid; gap: 5px; font-size: 13px; }
.nprefs legend { font-size: 12px; color: var(--muted); padding: 0 4px; }
.nprefs label { display: flex; gap: 7px; align-items: center; }
.nprefs small { font-size: 11px; opacity: 0.7; }
.row { display: flex; gap: 8px; justify-content: flex-end; }
.ok { margin: 0; color: var(--mint); } .err { margin: 0; color: #ff8a8a; }
.links { margin: 6px 0 0; text-align: center; font-size: 12px; opacity: 0.8; }
</style>
