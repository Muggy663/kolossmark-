<script setup lang="ts">
// Startseite: Wal in 3D im Hintergrund, links worum es geht, rechts Anmelden oder Registrieren.
import HeroBackdrop from './HeroBackdrop.vue'
import { defineAsyncComponent, ref } from 'vue'
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, sendPasswordResetEmail, sendEmailVerification,
} from 'firebase/auth'
import { Mail, Lock, Eye, EyeOff, Building2, Rocket, Users, HeartHandshake, Hammer, Swords, Gem, Sparkles } from 'lucide-vue-next'
import { CHANGELOG } from '../shared/community'
import { eventAt } from '../shared/events'
import { BUILDING_KEYS } from '../shared/economy'
import { MINIGAMES } from '../shared/minigame'
import { HEROES } from '../shared/heroes'
import { auth, errMsg } from '../firebase'
import { APP_VERSION } from '../version'
import { webglOk } from '../webgl'
import { openLegal } from '../legal'
import LegalLinks from './LegalLinks.vue'
const LoginHero3D = defineAsyncComponent(() => import('./LoginHero3D.vue'))

const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const showPw = ref(false)
const error = ref('')
const info = ref('')
const busy = ref(false)
const agree = ref(false)
const use3d = ref(webglOk())

async function run(fn: () => Promise<unknown>) {
  error.value = ''; info.value = ''; busy.value = true
  try { await fn() } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
const submit = () => mode.value === 'register' && !agree.value ? (error.value = 'Bitte bestätige zuerst die Nutzungsbedingungen und die Datenschutzerklärung.') : run(() => mode.value === 'login'
  ? signInWithEmailAndPassword(auth, email.value, password.value)
  : createUserWithEmailAndPassword(auth, email.value, password.value).then((c) => sendEmailVerification(c.user).catch(() => {})))
const google = () => mode.value === 'register' && !agree.value ? (error.value = 'Bitte bestätige zuerst die Nutzungsbedingungen und die Datenschutzerklärung.') : run(() => signInWithPopup(auth, new GoogleAuthProvider()))
const reset = () => {
  if (!email.value) { error.value = 'Gib zuerst deine E-Mail-Adresse ein.'; return }
  return run(async () => {
    await sendPasswordResetEmail(auth, email.value)
    info.value = 'E-Mail zum Zurücksetzen wurde gesendet.'
  })
}
// Aktuelle Infos: kommen aus dem Spiel selbst, damit die Startseite bei jeder neuen Version von allein stimmt
const latest = CHANGELOG[0]
const FACTS = [
  { n: 20, label: 'Wal-Stufen' }, { n: BUILDING_KEYS.length, label: 'Gebäude' },
  { n: MINIGAMES.length, label: 'Minispiele' }, { n: Object.keys(HEROES).length, label: 'Kommandanten' },
]
const dateDe = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
const liveText = (() => {
  const now = Date.now(), ev = eventAt(now)
  if (ev) return `${ev.icon} ${ev.name} läuft gerade: ${ev.desc}`
  const day = 86_400_000, base = Math.floor(now / day) * day
  for (let k = 1; k <= 7; k++) {
    const n = eventAt(base + k * day + 3_600_000)
    if (n) return `Nächstes Ereignis: ${n.icon} ${n.name} am ${new Date(n.startsAt).toLocaleDateString('de-DE', { weekday: 'long' })}`
  }
  return 'Im System ist es gerade ruhig.'
})()
function startNow() {
  mode.value = 'register'
  setTimeout(() => { const f = document.querySelector<HTMLInputElement>('.card input[type=email]'); f?.scrollIntoView({ behavior: 'smooth', block: 'center' }); f?.focus({ preventScroll: true }) }, 60)
}
// Bilder aus dem echten Spiel (erzeugt mit scripts/make-shots.mjs)
const SHOTS = [
  { src: '/shots/stadt.jpg', title: 'Deine Stadt auf dem Wal', alt: 'Die 3D-Stadt auf dem Rücken eines Sternenwals', w: 1280, h: 720 },
  { src: '/shots/kampf.jpg', title: 'Kämpfe in 3D', alt: 'Ein Raumkampf in 3D mit Jägern und Türmen', w: 1280, h: 720 },
  { src: '/shots/karte.jpg', title: 'Sternenkarte', alt: 'Wale ziehen durch das Sternsystem Seraph-7', w: 1280, h: 720 },
  { src: '/shots/turm.jpg', title: 'Der Leerenturm', alt: 'Der Leerenturm aus leuchtenden Etagen', w: 1280, h: 720 },
  { src: '/shots/minispiel.jpg', title: '15 Minispiele', alt: 'Das Minispiel Splitterjagd mit Kristallen und Quallen', w: 522, h: 642 },
]
const FEATURES = [
  { icon: Building2, title: 'Stadt auf dem Wal', text: 'Baue Bohrer, Labore und Werften auf dem Rücken deines Sternenkolosses.' },
  { icon: Rocket, title: 'Schwärme züchten', text: 'Schicke Jäger auf Raubzug, erkunde die Leere und erklimme den Leerenturm.' },
  { icon: Users, title: 'Herden gründen', text: 'Schwimm mit Freunden im Verbund und erlege gemeinsam die Uralten.' },
  { icon: HeartHandshake, title: 'Fair und kostenlos', text: 'Kein Echtgeld, kein Pay-to-win. Läuft im Browser und als App.' },
]
// Sternenhimmel mit festen Positionen (kein Zufall, damit nichts springt), Zahlen und Laufband
const STARS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 37.3) % 100, y: (i * 61.7) % 100, s: 1 + (i % 3), d: (i * 0.37) % 5, o: 0.3 + (i % 5) * 0.14 }))
const TICKER = ['⚔ Kämpfe in 3D', '🐋 20 Wal-Stufen', '🎖 Kommandanten', '🛰 Außenposten', '🌀 Vorrh-12', '🗼 Leerenturm', '👥 Herden', '🧬 Genom', '🛸 Mutterschiff', '🏆 Erstsiege']
</script>

<template>
  <div class="landing">
    <LoginHero3D v-if="use3d" @failed="use3d = false" />
    <HeroBackdrop v-else />
    <div class="veil" />
    <div class="sky" aria-hidden="true">
      <span class="blob b1" /><span class="blob b2" /><span class="blob b3" />
      <i v-for="(s, i) in STARS" :key="i" class="st" :style="{ left: s.x + '%', top: s.y + '%', width: s.s + 'px', height: s.s + 'px', animationDelay: s.d + 's', opacity: s.o }" />
      <b class="shoot s1" /><b class="shoot s2" />
    </div>
    <header class="brand"><span class="logo">K</span><span class="word">KOLOSSMARK</span><span class="alpha" title="Spielstände können während der Alpha zurückgesetzt werden">Alpha {{ APP_VERSION }}</span></header>

    <main class="layout">
      <section class="pitch">
        <h1>Deine Stadt auf dem Rücken eines <em>Sternenwals</em>.</h1>
        <p class="sub">Ein ruhiges Strategiespiel im Sternsystem Seraph-7. Bauen, züchten, erkunden: in kurzen Runden, wann immer du Zeit hast.</p>
        <button type="button" class="cta" @click="startNow"><Sparkles :size="17" /> Kostenlos loslegen</button>
        <div class="steps" aria-label="So läuft ein Spiel">
          <span><Hammer :size="15" /> Bauen</span><i /><span><Gem :size="15" /> Züchten</span><i /><span><Swords :size="15" /> Erobern</span>
        </div>
        <div class="stats">
          <div v-for="f in FACTS" :key="f.label"><b>{{ f.n }}</b><span>{{ f.label }}</span></div>
        </div>
        <div class="news">
          <div class="nh"><span class="nb">NEU</span><b>Version {{ latest.version }}</b><small>{{ dateDe(latest.date) }}</small></div>
          <ul><li v-for="(it, i) in latest.items.slice(0, 3)" :key="i">{{ it }}</li></ul>
        </div>
        <p class="live"><span class="dot" /> {{ liveText }}</p>
        <ul class="feats">
          <li v-for="f in FEATURES" :key="f.title"><span class="fi"><component :is="f.icon" :size="18" /></span><div><b>{{ f.title }}</b><small>{{ f.text }}</small></div></li>
        </ul>
        <section class="shots" aria-label="Bilder aus dem Spiel">
          <h2>So sieht es aus</h2>
          <div class="strip">
            <figure v-for="x in SHOTS" :key="x.src"><img :src="x.src" :alt="x.alt" :width="x.w" :height="x.h" loading="lazy" decoding="async" /><figcaption>{{ x.title }}</figcaption></figure>
          </div>
        </section>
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
        <label v-if="mode === 'register'" class="agree"><input v-model="agree" type="checkbox" data-testid="agree" /><span>Ich bin mindestens 16 Jahre alt und akzeptiere die <a href="#nutzung" @click.prevent="openLegal('nutzung')">Nutzungsbedingungen</a> und die <a href="#datenschutz" @click.prevent="openLegal('datenschutz')">Datenschutzerklärung</a>.</span></label>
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
    <div class="marquee" aria-hidden="true"><div class="track"><span v-for="(t, i) in [...TICKER, ...TICKER]" :key="i">{{ t }}</span></div></div>
    <p class="promise">Kostenlos spielbar · ohne Pay-to-Win · ein Spiel für Zwischendurch</p>
    <footer class="foot">Community-Projekt in Entwicklung · Spielstände können in der Alpha zurückgesetzt werden<br /><LegalLinks /></footer>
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
.agree { display: flex; gap: 8px; align-items: flex-start; font-size: 12px; line-height: 1.4; color: rgba(215,225,255,0.85); cursor: pointer; }
.agree input { margin-top: 2px; flex: none; }
.agree a { color: var(--cyan); }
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
/* Himmel: ziehende Farbwolken, funkelnde Sterne, Sternschnuppen. Nur Deko im Hintergrund, nichts davon liegt unter Knöpfen. */
.sky { position: fixed; inset: 0; z-index: 1; pointer-events: none; overflow: hidden; }
.st { position: absolute; border-radius: 50%; background: #dfe8ff; box-shadow: 0 0 6px rgba(190,210,255,0.8); animation: twinkle 4s ease-in-out infinite; }
.blob { position: absolute; width: 46vmax; height: 46vmax; border-radius: 50%; filter: blur(70px); opacity: 0.32; mix-blend-mode: screen; }
.b1 { left: -12vmax; top: -10vmax; background: radial-gradient(circle, #5a3ad8, transparent 65%); animation: drift1 26s ease-in-out infinite alternate; }
.b2 { right: -14vmax; top: 18vh; background: radial-gradient(circle, #1a8ad0, transparent 65%); animation: drift2 32s ease-in-out infinite alternate; }
.b3 { left: 28vw; bottom: -22vmax; background: radial-gradient(circle, #d04aa8, transparent 65%); opacity: 0.22; animation: drift1 38s ease-in-out infinite alternate-reverse; }
.shoot { position: absolute; width: 140px; height: 2px; border-radius: 2px; background: linear-gradient(90deg, rgba(255,255,255,0), #fff); opacity: 0; transform: rotate(28deg); }
.s1 { left: 12%; top: 14%; animation: shoot 9s 2s linear infinite; }
.s2 { left: 48%; top: 6%; animation: shoot 13s 7s linear infinite; }
.stats { display: grid; grid-template-columns: repeat(4, auto); justify-content: start; gap: 8px 22px; margin: -2px 0 18px; }
.stats div { display: grid; line-height: 1.05; }
.stats b { font: 700 28px var(--display); background: linear-gradient(90deg, #7fe3ff, #a99bff 60%, #ff9be6); -webkit-background-clip: text; background-clip: text; color: transparent; }
.stats span { font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; color: #aab6dd; }
.feats li { transition: transform .3s cubic-bezier(.2,.8,.3,1), border-color .3s, box-shadow .3s; }
.feats li:hover { transform: translateY(-3px); border-color: rgba(170,200,255,0.5); box-shadow: 0 14px 30px rgba(0,0,0,0.4), 0 0 24px rgba(127,227,255,0.12); }
.pitch h1 em { background-size: 200% auto; animation: shimmer2 6s linear infinite; }
.marquee { position: relative; z-index: 2; overflow: hidden; margin: 14px 0 0; padding: 7px 0; border-block: 1px solid rgba(150,180,255,0.14); background: rgba(8,12,30,0.35);
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent); mask-image: linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent); }
.track { display: flex; width: max-content; gap: 34px; animation: scrollx 40s linear infinite; }
.track span { white-space: nowrap; font-size: 12.5px; letter-spacing: 0.6px; color: #c8d6ff; }
@keyframes twinkle { 0%, 100% { transform: scale(0.7); filter: brightness(0.7); } 50% { transform: scale(1.25); filter: brightness(1.4); } }
@keyframes drift1 { to { transform: translate(8vmax, 6vmax) scale(1.12); } }
@keyframes drift2 { to { transform: translate(-7vmax, -5vmax) scale(1.1); } }
@keyframes shoot { 0% { opacity: 0; transform: translate(0, 0) rotate(28deg); } 3% { opacity: 1; } 9% { opacity: 0; transform: translate(320px, 170px) rotate(28deg); } 100% { opacity: 0; transform: translate(320px, 170px) rotate(28deg); } }
@keyframes shimmer2 { to { background-position: 200% center; } }
@keyframes scrollx { to { transform: translateX(-50%); } }
@media (max-width: 900px) { .stats { grid-template-columns: repeat(4, 1fr); gap: 8px 10px; } .stats b { font-size: 22px; } .stats span { font-size: 10px; } }
@media (prefers-reduced-motion: reduce) { .feats li, .pitch h1, .pitch .sub, .steps, .card, .primary::after, .st, .blob, .shoot, .track, .pitch h1 em { animation: none; opacity: 1; } .shoot { opacity: 0; } }
@media (max-width: 900px) {
  .veil { background: linear-gradient(180deg, rgba(4,5,12,0.2) 0%, rgba(4,5,12,0.55) 40%, rgba(4,5,12,0.85) 100%); }
  .brand { padding: 16px 18px 0; }
  .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 16px 16px 8px !important; min-height: 0; }
  /* Oben Luft für den Wal, dann Titel, Formular, danach die Merkmale */
  .pitch { display: contents; }
  .pitch h1 { order: 1; margin: 22vh 0 0; font-size: clamp(26px, 8vw, 36px); text-shadow: 0 4px 24px rgba(0,0,0,0.7); }
  .sub { order: 2; margin: 0; font-size: 14.5px; }
  .cta { order: 3; margin: 0; justify-content: center; }
  .card { order: 4; padding: 18px; }
  .stats { order: 5; margin: 4px 0 0; }
  .news { order: 6; margin: 0; max-width: none; }
  .live { order: 7; margin: 0; max-width: none; }
  .steps { order: 8; margin: 0; flex-wrap: wrap; }
  .feats { order: 9; grid-template-columns: 1fr; }
  .shots { order: 10; }
}
@media (max-height: 520px) and (orientation: landscape) {
  .layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; padding: 10px 18px !important; }
  .pitch { display: block; }
  .pitch h1 { margin: 0 0 8px; font-size: 26px; }
  .sub { margin-bottom: 10px; font-size: 13px; }
  .feats, .stats { display: none; }
}
.cta { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 16px; padding: 12px 24px; border-radius: 16px; border: none; font: 700 15.5px var(--font); color: #06081a; cursor: pointer; position: relative; overflow: hidden;
  background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 12px 34px rgba(140,160,255,0.42), 0 0 0 0 rgba(160,170,255,0.5); animation: ctapulse 2.8s ease-in-out infinite; }
.cta::after { content: ''; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.5) 50%, transparent 70%); transform: translateX(-120%); animation: ctashine 3.6s ease-in-out infinite; }
@keyframes ctapulse { 50% { box-shadow: 0 14px 40px rgba(140,160,255,0.6), 0 0 0 10px rgba(160,170,255,0); } }
@keyframes ctashine { 55%, 100% { transform: translateX(120%); } }
.news { max-width: 520px; margin: 0 0 12px; padding: 10px 14px; border-radius: 16px; border: 1px solid rgba(255,215,106,0.32); background: linear-gradient(160deg, rgba(40,32,80,0.5), rgba(10,14,36,0.55)); backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(0,0,0,0.3); }
.nh { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.nh b { font-family: var(--display); color: #fff; }
.nh small { margin-left: auto; color: #aab6dd; }
.nb { padding: 2px 8px; border-radius: 999px; font: 800 10px var(--font); letter-spacing: 0.8px; color: #1a1204; background: linear-gradient(135deg, #ffe08a, #ffb020); animation: nbpulse 2s ease-in-out infinite; }
@keyframes nbpulse { 50% { box-shadow: 0 0 14px rgba(255,200,80,0.7); } }
.news ul { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 4px; }
.news li { font-size: 12.5px; line-height: 1.4; color: #d3dbf5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.live { display: flex; align-items: center; gap: 8px; max-width: 520px; margin: 0 0 14px; font-size: 12.5px; color: #cfe0ff; }
.live .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #7dffb0; box-shadow: 0 0 10px #7dffb0; animation: nbpulse 1.6s ease-in-out infinite; }
.shots { max-width: 560px; margin: 14px 0 0; }
.shots h2 { margin: 0 0 8px; font: 700 12px var(--font); letter-spacing: 1.2px; text-transform: uppercase; color: #aab6dd; }
.strip { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 8px; -webkit-overflow-scrolling: touch; }
.strip::-webkit-scrollbar { height: 6px; } .strip::-webkit-scrollbar-thumb { background: rgba(150,180,255,0.3); border-radius: 3px; }
.strip figure { position: relative; flex: none; margin: 0; scroll-snap-align: start; border-radius: 14px; overflow: hidden; border: 1px solid rgba(150,180,255,0.25); box-shadow: 0 12px 30px rgba(0,0,0,0.4); transition: transform .3s cubic-bezier(.2,.8,.3,1), box-shadow .3s; }
.strip figure:hover { transform: translateY(-3px); box-shadow: 0 16px 36px rgba(0,0,0,0.5), 0 0 26px rgba(127,227,255,0.18); }
.strip img { display: block; height: 190px; width: auto; max-width: none; background: #0a0d24; }
.strip figcaption { position: absolute; left: 0; right: 0; bottom: 0; padding: 22px 12px 8px; font: 700 12.5px var(--display); color: #fff; background: linear-gradient(0deg, rgba(4,5,18,0.85), transparent); }
@media (max-height: 520px) and (orientation: landscape) { .news, .live, .shots { display: none; } }
@media (prefers-reduced-motion: reduce) { .cta, .cta::after, .nb, .live .dot { animation: none; } }
</style>
