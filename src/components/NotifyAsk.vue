<script setup lang="ts">
// Einmalige Frage nach dem ersten gewonnenen Raubzug: Soll der Koloss Bescheid geben (fertige Bauten, heimkehrende Flotten, Angriffe)?
// Erst nach „Ja“ fragt der Browser selbst nach. Wer „Später“ wählt, findet den Schalter im Menü.
import { Bell, Hammer, Rocket, Siren } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useEscClose } from '../escClose'
const emit = defineEmits<{ yes: []; later: [] }>()
useEscClose(() => emit('later'))
const yesBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => yesBtn.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="overlay" @click.self="emit('later')">
    <div class="modal ask" role="dialog" aria-modal="true" aria-labelledby="ask-h">
      <div class="bell"><Bell :size="22" /></div>
      <h2 id="ask-h">{{ $t('Soll dein Koloss dich rufen?') }}</h2>
      <p class="lead">{{ $t('Kolossmark läuft weiter, während du weg bist. Wir sagen dir Bescheid, wenn es sich lohnt reinzuschauen:') }}</p>
      <ul>
        <li><Hammer :size="16" /> {{ $t('ein Bau oder eine Zucht ist fertig') }}</li>
        <li><Rocket :size="16" /> {{ $t('deine Flotte ist zurück') }}</li>
        <li><Siren :size="16" /> {{ $t('ein Angriff auf deinen Koloss droht') }}</li>
      </ul>
      <p class="small">{{ $t('Keine Werbung. Abschalten kannst du es jederzeit im Menü.') }}</p>
      <p class="small">{{ $t('Bei „Ja, gerne“ fragt dein Browser gleich noch einmal. Dort musst du „Erlauben“ wählen.') }}</p>
      <div class="acts">
        <button @click="emit('later')">{{ $t('Später') }}</button>
        <button ref="yesBtn" class="primary" @click="emit('yes')">{{ $t('Ja, gerne') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,4,14,0.62); backdrop-filter: blur(6px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(400px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 22px 20px 18px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,28,64,0.92), rgba(8,10,26,0.95)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6);
  animation: rise .35s cubic-bezier(.2,.8,.3,1); }
@keyframes rise { from { transform: translateY(14px); opacity: 0; } to { transform: none; opacity: 1; } }
.bell { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; margin-bottom: 10px; color: #06081a;
  background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 24px rgba(169,155,255,0.5); }
h2 { margin: 0 0 8px; font-size: 18px; }
.lead { margin: 0 0 10px; font-size: 13.5px; line-height: 1.5; color: #cfd8f5; }
ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 7px; }
li { display: flex; gap: 9px; align-items: center; font-size: 13px; padding: 8px 11px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,0.03); }
li svg { flex: none; color: var(--cyan); }
.small { margin: 0 0 14px; font-size: 11.5px; color: var(--muted); }
.acts { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.acts button { padding: 8px 16px; }
@media (max-height: 520px) {
  .modal { width: min(560px, 100%); padding: 14px 16px; }
  ul { grid-template-columns: 1fr 1fr 1fr; }
  .bell { display: none; }
}
</style>
