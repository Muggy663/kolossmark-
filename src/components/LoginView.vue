<script setup lang="ts">
// Startseite: Wal in 3D im Hintergrund, links worum es geht, rechts Anmelden oder Registrieren.
import HeroBackdrop from './HeroBackdrop.vue'
import { defineAsyncComponent, ref } from 'vue'
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, sendPasswordResetEmail,
} from 'firebase/auth'
import { Mail, Lock, Eye, EyeOff, Building2, Rocket, Users, HeartHandshake, Hammer, Swords, Gem } from 'lucide-vue-next'
import { auth, errMsg } from '../firebase'
import { APP_VERSION } from '../version'
import { webglOk } from '../webgl'
const LoginHero3D = defineAsyncComponent(() => import('./LoginHero3D.vue'))

const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const showPw = ref(false)
const error = ref('')
const info = ref('')
const busy = ref(false)
const use3d = ref(webglOk())

async function run(fn: () => Promise<unknown>) {
  error.value = ''; info.value = ''; busy.value = true
  try { await fn() } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
const submit = () => run(() => mode.value === 'login'
  ? signInWithEmailAndPassword(auth, email.value, password.value)
  : createUserWithEmailAndPassword(auth, email.value, password.value))
const google = () => run(() => signInWithPopup(auth, new GoogleAuthProvider()))
const reset = () => {
  if (!email.value) { error.value = 'Gib zuerst deine E-Mail-Adresse ein.'; return }
  return run(async () => {
    await sendPasswordResetEmail(auth, email.value)
    info.value = 'E-Mail zum Zurücksetzen wurde gesendet.'
  })
}
const FEATURES = [
  { icon: Building2, title: 'Stadt auf dem Wal', text: 'Baue Bohrer, Labore und Werften auf dem Rücken deines Sternenkolosses.' },
  { icon: Rocket, title: 'Schwärme züchten', text: 'Schicke Jäger auf Raubzug, erkunde die Leere und erklimme den Leerenturm.' },
  { icon: Users, title: 'Herden gründen', text: 'Schwimm mit Freunden im Verbund und erlege gemeinsam die Uralten.' },
  { icon: HeartHandshake, title: 'Fair und kostenlos', text: 'Kein Echtgeld, kein Pay-to-win. Läuft im Browser und als App.' },
]
</script>

<template>
  <div class="landing">
    <LoginHero3D v-if="use3d" @failed="use3d = false" />
    <HeroBackdrop v-else />
    <div class="veil" />
    <header class="brand"><span class="logo">K</span><span class="word">KOLOSSMARK</span><span class="alpha" title="Spielstände können während der Alpha zurückgesetzt werden">Alpha {{ APP_VERSION }}</span></header>

    <main class="layout">
      <section class="pitch">
        <h1>Deine Stadt auf dem Rücken eines <em>Sternenwals</em>.</h1>
        <p class="sub">Ein ruhiges Strategiespiel im Sternsystem Seraph-7. Bauen, züchten, erkunden: in kurzen Runden, wann immer du Zeit hast.</p>
        <div class="steps" aria-label="So läuft ein Spiel">
          <span><Hammer :size="15" /> Bauen</span><i /><span><Gem :size="15" /> Züchten</span><i /><span><Swords :size="15" /> Erobern</span>
        </div>
        <ul class="feats">
          <li v-for="f in FEATURES" :key="f.title"><span class="fi"><component :is="f.icon" :size="18" /></span><div><b>{{ f.title }}</b><small>{{ f.text }}</small></div></li>
        </ul>
      </section>

      <form class="card" @submit.prevent="submit">
        <div class="seg" role="tablist">
          <button type="button" role="tab" :aria-selected="mode === 'login'" :class="{ on: mode === 'login' }" @click="mode = 'login'">Anmelden</button>
          <button type="button" role="tab" :aria-selected="mode === 'register'" :class="{ on: mode === 'register' }" @click="mode = 'register'">Registrieren</button>
        </div>
        <h2>{{ mode === 'login' ? 'Willkommen zurück, Kommandant' : 'Dein Koloss wartet' }}</h2>
        <label class="field"><Mail :size="16" /><input v-model="email" type="email" placeholder="E-Mail" autocomplete="email" required /></label>
        <label class="field"><Lock :size="16" />
          <input v-model="password" :type="showPw ? 'text' : 'password'" placeholder="Passwort (mind. 6 Zeichen)"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" minlength="6" required />
          <button type="button" class="eye" :title="showPw ? 'Passwort verbergen' : 'Passwort zeigen'" @click="showPw = !showPw"><EyeOff v-if="showPw" :size="16" /><Eye v-else :size="16" /></button>
        </label>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
        <p v-if="info" class="info">{{ info }}</p>
        <button type="submit" class="primary" :disabled="busy">{{ mode === 'login' ? 'Anmelden' : 'Konto erstellen und loslegen' }}</button>
        <div class="or"><span>oder</span></div>
        <button type="button" class="google" :disabled="busy" @click="google">
          <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
          Mit Google fortfahren
        </button>
        <p class="links">
          <a href="#" @click.prevent="mode = mode === 'login' ? 'register' : 'login'">{{ mode === 'login' ? 'Neues Konto erstellen' : 'Ich habe schon ein Konto' }}</a>
          <a v-if="mode === 'login'" href="#" @click.prevent="reset">Passwort vergessen?</a>
        </p>
      </form>
    </main>
    <p class="promise">Kostenlos spielbar · ohne Pay-to-Win · ein Spiel für Zwischendurch</p>
    <footer class="foot">Community-Projekt in Entwicklung · Spielstände können in der Alpha zurückgesetzt werden</footer>
  </div>
</template>

<style scoped>
.landing { position: fixed; inset: 0; overflow-y: auto; overflow-x: hidden; color: var(--text); font-family: var(--font);
  background: radial-gradient(ellipse at 70% 30%, rgba(90,50,170,0.35), transparent 60%), radial-gradient(ellipse at 20% 80%, rgba(20,90,170,0.3), transparent 60%), #04050c; }
.veil { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, rgba(4,5,12,0.75) 0%, rgba(4,5,12,0.15) 45%, rgba(4,5,12,0.35) 100%); }
.brand { position: relative; z-index: 2; display: flex; align-items: center; gap: 10px; padding: 22px 32px 0; }
.logo { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; font-family: var(--display); font-weight: 800; color: #06081a;
  background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 18px rgba(169,155,255,0.5); }
.word { font-family: var(--display); font-weight: 700; letter-spacing: 4px; font-size: 15px; }
.alpha { font-size: 11px; color: #ffd0f4; padding: 2px 9px; border-radius: 999px; border: 1px solid rgba(255,138,224,0.45); background: rgba(122,42,106,0.35); }
.layout { position: relative; z-index: 2; min-height: calc(100dvh - 120px); padding-top: 18vh !important; display: grid; grid-template-columns: minmax(0, 560px) 380px; justify-content: space-between; align-items: center; gap: 40px; padding: 24px 32px; max-width: 1240px; margin: 0 auto; box-sizing: border-box; }
.pitch h1 { font-family: var(--display); font-size: clamp(30px, 4vw, 50px); line-height: 1.08; margin: 0 0 14px; letter-spacing: -0.5px; }
.pitch h1 em { font-style: normal; background: linear-gradient(90deg, #7fe3ff, #a99bff 50%, #ff9be6); -webkit-background-clip: text; background-clip: text; color: transparent; }
.sub { margin: 0 0 22px; font-size: 15.5px; line-height: 1.55; color: #c8d0ec; max-width: 480px; }
.feats { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; max-width: 540px; }
.feats li { display: flex; gap: 10px; align-items: flex-start; padding: 11px 12px; border-radius: 14px; background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.6)); border: 1px solid var(--line); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.feats b { display: block; font-size: 13.5px; margin-bottom: 2px; }
.feats small { font-size: 12px; color: var(--muted); line-height: 1.4; }
.fi { flex: 0 0 auto; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--cyan); background: rgba(127,227,255,0.12); border: 1px solid rgba(127,227,255,0.3); }
.card { box-sizing: border-box; width: 100%; max-width: none; min-width: 0; display: grid; gap: 12px; padding: 22px; border-radius: 22px; background: linear-gradient(160deg, rgba(22,28,64,0.78), rgba(8,11,28,0.86)); border: 1px solid var(--line-strong);
  backdrop-filter: blur(22px) saturate(1.5); -webkit-backdrop-filter: blur(22px) saturate(1.5); box-shadow: 0 24px 70px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08); }
.card h2 { margin: 2px 0 0; font-family: var(--display); font-size: 19px; }
.seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 14px; background: rgba(4,6,18,0.6); border: 1px solid var(--line); }
.seg button { padding: 8px !important; border-radius: 11px !important; font-weight: 600; font-size: 13px; background: transparent !important; border-color: transparent !important; box-shadow: none !important; color: var(--muted); }
.seg button.on { color: #06081a; background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6) !important; }
.field { display: flex; align-items: center; gap: 9px; padding: 0 12px; border-radius: 13px; background: rgba(4,6,18,0.65); border: 1px solid var(--line); color: var(--muted); transition: border-color .2s, box-shadow .2s; }
.field:focus-within { border-color: rgba(127,227,255,0.7); box-shadow: 0 0 0 3px rgba(127,227,255,0.15); color: var(--cyan); }
.field input { flex: 1; min-width: 0; width: 100%; padding: 12px 0; border: none !important; outline: none; background: transparent !important; color: var(--text); font-size: 15px; box-shadow: none !important; }
.eye { padding: 4px !important; background: none !important; border: none !important; box-shadow: none !important; color: var(--muted); display: grid; place-items: center; }
.primary { padding: 12px !important; border-radius: 13px !important; font-weight: 700; font-size: 15px; color: #06081a !important; border: none !important;
  background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6) !important; box-shadow: 0 10px 28px rgba(140,160,255,0.35) !important; }
.or { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 12px; }
.or::before, .or::after { content: ''; flex: 1; height: 1px; background: var(--line); }
.google { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 11px !important; border-radius: 13px !important; font-weight: 600; font-size: 14px; background: rgba(255,255,255,0.06) !important; }
.links { display: flex; justify-content: space-between; gap: 10px; margin: 0; font-size: 12.5px; }
.links a { color: var(--cyan); text-decoration: none; }
.err { margin: 0; color: #ffb0b0; font-size: 13px; padding: 8px 10px; border-radius: 10px; background: rgba(150,40,40,0.25); border: 1px solid rgba(255,120,100,0.35); }
.info { margin: 0; color: var(--mint); font-size: 13px; }
.foot { position: relative; z-index: 2; text-align: center; font-size: 11.5px; color: rgba(200,210,255,0.5); padding: 6px 16px 18px; }
/* Belebung: Karten steigen nacheinander auf, Formular schwebt leicht, Knopf glänzt */
.steps { display: flex; align-items: center; gap: 10px; margin: -6px 0 16px; font-size: 13px; font-weight: 600; color: #dfe7ff; }
.steps span { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: rgba(30,40,90,0.55); border: 1px solid rgba(150,180,255,0.25); backdrop-filter: blur(10px); }
.steps i { width: 22px; height: 1px; background: linear-gradient(90deg, rgba(127,227,255,0.7), rgba(255,155,230,0.7)); }
.feats li { opacity: 0; animation: rise .7s cubic-bezier(.2,.8,.3,1) forwards; }
.feats li:nth-child(1) { animation-delay: .15s; } .feats li:nth-child(2) { animation-delay: .27s; } .feats li:nth-child(3) { animation-delay: .39s; } .feats li:nth-child(4) { animation-delay: .51s; }
.pitch h1, .pitch .sub, .steps { animation: rise .8s cubic-bezier(.2,.8,.3,1) both; } .pitch .sub { animation-delay: .08s; } .steps { animation-delay: .12s; }
.card { animation: rise .9s .2s cubic-bezier(.2,.8,.3,1) both; box-shadow: 0 24px 70px rgba(0,0,0,0.5), 0 0 60px rgba(130,110,255,0.14); }
.primary { position: relative; overflow: hidden; }
.primary::after { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 25%, rgba(255,255,255,0.45) 50%, transparent 75%); transform: translateX(-120%); animation: shine 3.6s 1.5s ease-in-out infinite; }
.promise { position: relative; z-index: 2; margin: 0; padding: 8px 16px 0; text-align: center; font-size: 12px; letter-spacing: 0.4px; color: #bdf4ff; opacity: 0.85; }
@keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes shine { 60%, 100% { transform: translateX(120%); } }
@media (prefers-reduced-motion: reduce) { .feats li, .pitch h1, .pitch .sub, .steps, .card, .primary::after { animation: none; opacity: 1; } }
@media (max-width: 900px) {
  .veil { background: linear-gradient(180deg, rgba(4,5,12,0.2) 0%, rgba(4,5,12,0.55) 40%, rgba(4,5,12,0.85) 100%); }
  .brand { padding: 16px 18px 0; }
  .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 16px 16px 8px !important; min-height: 0; }
  /* Oben Luft für den Wal, dann Titel, Formular, danach die Merkmale */
  .pitch { display: contents; }
  .pitch h1 { order: 1; margin: 22vh 0 0; font-size: clamp(26px, 8vw, 36px); text-shadow: 0 4px 24px rgba(0,0,0,0.7); }
  .sub { order: 2; margin: 0; font-size: 14.5px; }
  .card { order: 3; padding: 18px; }
  .feats { order: 4; grid-template-columns: 1fr; }
}
@media (max-height: 520px) and (orientation: landscape) {
  .layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; padding: 10px 18px !important; }
  .pitch { display: block; }
  .pitch h1 { margin: 0 0 8px; font-size: 26px; }
  .sub { margin-bottom: 10px; font-size: 13px; }
  .feats { display: none; }
}
</style>
