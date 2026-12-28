<script setup lang="ts">
// Startseite: oben die echte 3D-Stadt als großes Bild mit Live-Meldungen, links worum es geht, rechts Anmelden oder Registrieren.
// Darunter der Spielablauf in drei Schritten, Merkmale, Neuigkeiten und ein Abschluss-Aufruf.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, sendPasswordResetEmail, sendEmailVerification,
} from 'firebase/auth'
import { Mail, Lock, Eye, EyeOff, Building2, Rocket, Users, HeartHandshake, Hammer, Swords, Compass, Sparkles, ChevronDown, LogIn, ArrowRight, Smartphone, Ban, Clock, ShieldCheck, Plus, Gem } from 'lucide-vue-next'
import { CHANGELOG } from '../shared/community'
import { eventAt } from '../shared/events'
import { BUILDING_KEYS } from '../shared/economy'
import { MINIGAMES } from '../shared/minigame'
import { HEROES } from '../shared/heroes'
import { auth, errMsg, startAppCheck } from '../firebase'
import { APP_VERSION } from '../version'
import { openLegal } from '../legal'
import DonateLink from './DonateLink.vue'
import LangPicker from './LangPicker.vue'
import { invitedBy } from '../invite'
import { MENTEE_GIFT } from '../shared/mentor'
import { t as tl, intlLocale } from '../i18n'
/** Über einen Einladungslink gekommen: Name des Einladenden. */
const inviter = invitedBy()
import LegalLinks from './LegalLinks.vue'
import { preloadGame } from '../preloadGame'

// Wer über einen Einladungslink kommt, ist neu: gleich mit Registrieren beginnen
const mode = ref<'login' | 'register'>(invitedBy() ? 'register' : 'login')
const capsOn = ref(false)
const capsCheck = (e: KeyboardEvent) => { capsOn.value = !!e.getModifierState?.('CapsLock') }
const email = ref('')
const password = ref('')
const showPw = ref(false)
const error = ref('')
const info = ref('')
const busy = ref(false)
const agree = ref(false)

async function run(fn: () => Promise<unknown>) {
  error.value = ''; info.value = ''; busy.value = true
  startAppCheck()
  try { await fn() } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
const submit = () => mode.value === 'register' && !agree.value ? (error.value = tl('Bitte bestätige zuerst die Nutzungsbedingungen und die Datenschutzerklärung.')) : run(() => mode.value === 'login'
  ? signInWithEmailAndPassword(auth, email.value.trim(), password.value)
  : createUserWithEmailAndPassword(auth, email.value.trim(), password.value).then((c) => sendEmailVerification(c.user).catch(() => {})))
const google = () => mode.value === 'register' && !agree.value ? (error.value = tl('Bitte bestätige zuerst die Nutzungsbedingungen und die Datenschutzerklärung.')) : run(() => signInWithPopup(auth, new GoogleAuthProvider()))
const reset = () => {
  if (!email.value) { error.value = tl('Gib zuerst deine E-Mail-Adresse ein.'); return }
  return run(async () => {
    await sendPasswordResetEmail(auth, email.value)
    info.value = tl('E-Mail zum Zurücksetzen wurde gesendet.')
  })
}
// Aktuelle Infos: kommen aus dem Spiel selbst, damit die Startseite bei jeder neuen Version von allein stimmt
const latest = CHANGELOG[0]
const FACTS = [
  { n: 20, label: 'Wal-Stufen' }, { n: BUILDING_KEYS.length, label: 'Gebäude' },
  { n: MINIGAMES.length, label: 'Minispiele' }, { n: Object.keys(HEROES).length, label: 'Kommandanten' },
]
const dateDe = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString(intlLocale(), { day: 'numeric', month: 'long' })
const liveText = (() => {
  const now = Date.now(), ev = eventAt(now)
  if (ev) return `${ev.icon} ${ev.name} läuft gerade: ${ev.desc}`
  const day = 86_400_000, base = Math.floor(now / day) * day
  for (let k = 1; k <= 7; k++) {
    const n = eventAt(base + k * day + 3_600_000)
    if (n) return `Nächstes Ereignis: ${n.icon} ${n.name} am ${new Date(n.startsAt).toLocaleDateString(intlLocale(), { weekday: 'long' })}`
  }
  return 'Im System ist es gerade ruhig.'
})()
/** Zum Formular springen und das E-Mail-Feld fokussieren. */
function focusForm(m: 'login' | 'register') {
  mode.value = m
  setTimeout(() => { const f = document.querySelector<HTMLInputElement>('.card input[type=email]'); f?.scrollIntoView({ behavior: 'smooth', block: 'center' }); f?.focus({ preventScroll: true }) }, 60)
}
const startNow = () => focusForm('register')

// Kleine Meldungen wie im Spiel, die nacheinander über der Stadt auftauchen
const EVENTS = [
  { c: 'win', t: '⚔ Raubzug gewonnen · +12.480 Erz Beute' },
  { c: 'mint', t: '🐣 48 Schwarmjäger sind geschlüpft' },
  { c: 'gold', t: '🏗 Kristallsieb erreicht Stufe 9' },
  { c: 'violet', t: '🐋 Wochenwal geschlagen · Platz 1' },
  { c: 'pink', t: '🧩 Relikt „Gesang der Ahnen“ vollendet' },
  { c: 'cyan', t: '🌠 Komet gesichtet · Splitter regnen' },
]
const feed = ref<{ id: number; c: string; t: string }[]>([])
let feedN = 0, feedTimer = 0
function pushEvent() {
  const e = EVENTS[feedN % EVENTS.length]
  feed.value = [{ id: feedN++, ...e }, ...feed.value].slice(0, 3)
}
const landingEl = ref<HTMLElement | null>(null)
const reduceMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const hasIO = typeof IntersectionObserver !== 'undefined'
/** Ohne IntersectionObserver oder bei reduzierter Bewegung ist alles sofort sichtbar. */
// Handy/Touch: keine Einblendung beim Scrollen (iOS meldet beim Schwung-Scrollen verspätet, dann bleiben leere Lücken stehen)
const rvoff = reduceMotion || !hasIO || (typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none), (pointer: coarse), (max-width: 760px)').matches)
const stickyOn = ref(false)
let ioReveal: IntersectionObserver | null = null, ioCard: IntersectionObserver | null = null
onMounted(() => {
  preloadGame()
  pushEvent()
  if (!reduceMotion) feedTimer = window.setInterval(pushEvent, 2800)
  const root = landingEl.value
  if (root && hasIO) {
    if (!rvoff) {
      ioReveal = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); ioReveal?.unobserve(e.target) } }), { threshold: 0.1, rootMargin: '0px 0px -5% 0px' })
      root.querySelectorAll('.rv').forEach((el) => ioReveal?.observe(el))
    }
    const card = root.querySelector('.card')
    if (card) {
      ioCard = new IntersectionObserver(([e]) => { stickyOn.value = !e.isIntersecting && e.boundingClientRect.top < 0 })
      ioCard.observe(card)
    }
  }
})
onBeforeUnmount(() => { clearInterval(feedTimer); ioReveal?.disconnect(); ioCard?.disconnect() })
const toNews = () => document.getElementById('neu')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })

// Spielablauf in drei Schritten, mit Bildern aus dem echten Spiel (erzeugt mit scripts/make-shots.mjs)
const LOOP = [
  { icon: Hammer, title: 'Bauen', img: '/shots/stadt.webp', alt: 'Die 3D-Stadt auf dem Rücken eines Sternenwals',
    text: 'Bohrer, Labore und Werften wachsen auf dem Rücken deines Wals. Jede neue Stufe siehst du in der Stadt.' },
  { icon: Swords, title: 'Züchten und kämpfen', img: '/shots/kampf.webp', alt: 'Ein Raumkampf in 3D mit Jägern und Türmen',
    text: 'Züchte Schwärme in der Brutwerft und schick sie auf Raubzug. Jeder Kampf läuft vor deinen Augen in 3D ab.' },
  { icon: Compass, title: 'Erkunden', img: '/shots/karte.webp', alt: 'Wale ziehen durch das Sternsystem Seraph-7',
    text: 'Zieh durch Seraph-7, zähme wilde Kolosse und jag mit deiner Herde die Uralten.' },
]
// Galeriebilder erst nach dem Titelbild laden (Chrome lädt „lazy“-Bilder auf dem Handy sonst sofort mit, v0.99)
const picsReady = ref(document.readyState === 'complete')
if (!picsReady.value) window.addEventListener('load', () => { picsReady.value = true }, { once: true })
const SHOTS = [
  { src: '/shots/turm.webp', title: 'Der Leerenturm', alt: 'Der Leerenturm aus leuchtenden Etagen', w: 1280, h: 720 },
  { src: '/shots/minispiel.webp', title: `${MINIGAMES.length} Minispiele`, alt: 'Das Minispiel Splitterjagd mit Kristallen und Quallen', w: 522, h: 642 },
  { src: '/shots/stadt.webp', title: 'Deine Stadt auf dem Wal', alt: 'Die 3D-Stadt auf dem Rücken eines Sternenwals', w: 1280, h: 720 },
  { src: '/shots/kampf.webp', title: 'Kämpfe in 3D', alt: 'Ein Raumkampf in 3D mit Jägern und Türmen', w: 1280, h: 720 },
  { src: '/shots/karte.webp', title: 'Das Sternsystem Seraph-7', alt: 'Wale ziehen durch das Sternsystem Seraph-7', w: 1280, h: 720 },
]
// Die erste Stunde: Was ein neuer Spieler konkret erlebt
const FIRST_HOUR = [
  { when: 'Minute 0', title: 'Erster Ausbau', text: 'Dein Koloss schlüpft. Du baust Erzbohrer und Sieb aus, kurze Bauzeiten sind gratis.' },
  { when: 'Minute 10', title: 'Brut und erster Raubzug', text: 'Die Brutwerft liefert Schwarmjäger. Mit ihnen besiegst du deinen ersten wilden Koloss.' },
  { when: 'Minute 30', title: 'Genom und Herde', text: 'Du erforschst dein erstes Gen und findest eine Herde. Danach beginnt die Geschichte.' },
]
const stripEl = ref<HTMLElement | null>(null)
function scrollStrip(dir: number) { const el = stripEl.value; if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
const FEATURES = [
  { icon: Building2, title: 'Für Zwischendurch', text: 'Bauen und Züchten laufen weiter, während du weg bist. Fünf Minuten am Tag reichen.' },
  { icon: Rocket, title: 'Immer etwas los', text: 'Tagesmissionen, Leerenturm, Wochenwal, Tauchgänge und Ereignisse im System.' },
  { icon: Users, title: 'Gemeinsam stärker', text: 'Gründe eine Herde mit Freunden, chattet und erlegt zusammen die Uralten.' },
  { icon: HeartHandshake, title: 'Fair und kostenlos', text: 'Kein Echtgeld, kein Pay-to-Win. Läuft im Browser und als App.' },
]
// Sternenhimmel mit festen Positionen (kein Zufall, damit nichts springt)
const STARS = Array.from({ length: 60 }, (_, i) => ({ x: (i * 37.3) % 100, y: (i * 61.7) % 100, s: 1 + (i % 3), d: (i * 0.37) % 5, o: 0.3 + (i % 5) * 0.14 }))
// Kommandanten und Uralte mit Porträts aus dem Spiel (Namen sind Eigennamen, nicht übersetzt)
const HERO_LIST = Object.values(HEROES).slice(0, 4)
const BOSS_LIST = [{ key: 'brutmutter', name: 'Brutmutter Ysra' }, { key: 'urkoloss', name: 'Urkoloss Vhaal' }, { key: 'sternfresser', name: 'Sternfresser Kor’thal' }, { key: 'v-hueter', name: 'Torhüter Ul’Vas' }]
const PLEDGES = [
  { icon: ShieldCheck, title: 'Kein Pay-to-Win', text: 'Fortschritt gibt es nur durch Spielen. Spenden bringen keine Vorteile.' },
  { icon: Ban, title: 'Werbefrei', text: 'Keine Werbung und kein Echtgeld-Shop. Kolossmark bleibt kostenlos.' },
  { icon: Gem, title: 'Wenig Daten', text: 'Wir sammeln keine Tracking-Daten. Es zählt nur dein Spielstand.' },
]
const FAQ = [
  { q: 'Kostet Kolossmark etwas?', a: 'Nein. Das Spiel ist kostenlos und werbefrei. Für Geld gibt es keine Vorteile.' },
  { q: 'Muss ich etwas installieren?', a: 'Nein. Es läuft direkt im Browser. Auf dem Handy kannst du es als App zum Startbildschirm hinzufügen.' },
  { q: 'Wie viel Zeit brauche ich?', a: 'Fünf Minuten am Tag reichen. Bauen und Züchten laufen weiter, während du weg bist.' },
  { q: 'Kann ich mit Freunden spielen?', a: 'Ja. Gründe eine Herde, chattet miteinander und erlegt zusammen die Uralten.' },
]
const TICKER = ['⚔ Kämpfe in 3D', '🐋 20 Wal-Stufen', '🎖 Kommandanten', '🛰 Außenposten', '🌀 Vorrh-12', '🗼 Leerenturm', '👥 Herden', '🧬 Genom', '🛸 Mutterschiff', '🧩 Relikte']
</script>

<template>
  <div ref="landingEl" :class="['landing', { rvoff }]">
    <div class="sky" aria-hidden="true">
      <span class="blob b1" /><span class="blob b2" /><span class="blob b3" />
      <i v-for="(s, i) in STARS" :key="i" class="st" :style="{ left: s.x + '%', top: s.y + '%', width: s.s + 'px', height: s.s + 'px', animationDelay: s.d + 's', opacity: s.o }" />
      <b class="shoot s1" /><b class="shoot s2" />
    </div>

    <section class="hero">
      <div class="bg" aria-hidden="true"><picture><source srcset="/shots/stadt.webp" type="image/webp" /><img src="/shots/stadt.jpg" alt="" width="1280" height="720" fetchpriority="high" decoding="async" /></picture></div>
      <div class="veil" aria-hidden="true" />

      <header class="brand">
        <span class="logo">K</span><span class="word">KOLOSSMARK</span>
        <LangPicker menu class="herolang" />
        <button type="button" class="hlogin" @click="focusForm('login')"><LogIn :size="15" /> {{ $t('Anmelden') }}</button>
      </header>

      <!-- Meldungen liegen auf dem Handy unter der Kopfzeile, nie über der Sprachwahl -->
      <TransitionGroup tag="div" name="ev" class="feed ftop" aria-hidden="true">
        <div v-for="(e, i) in feed" :key="e.id" :class="['ev', e.c]" :style="{ '--k': i }">{{ $t(e.t) }}</div>
      </TransitionGroup>

      <main class="layout">
        <section class="pitch">
          <p v-if="inviter" class="invited" v-html="$tr(`<b>${inviter}</b> hat dich eingeladen. Du startest mit +${MENTEE_GIFT.chronit} Chronit und einem Rohstoffpaket, und ${inviter} begleitet dich als Mentor.`)" />
          <a class="vpill" href="#neu" :title="$t('Spielstände können während der Alpha zurückgesetzt werden')" @click.prevent="toNews"><span class="vdot" /><b>{{ $t(`Alpha ${APP_VERSION}`) }}</b><span class="vsep" /><span>{{ $t('Was ist neu') }}</span><ArrowRight :size="13" /></a>
          <p class="eyebrow"><span>{{ $t('Kostenlos') }}</span><span>{{ $t('Browser und App') }}</span><span>{{ $t('Ohne Pay-to-Win') }}</span></p>
          <h1 v-html="$tr('Deine Stadt auf dem Rücken eines <em>Sternenwals</em>.')" />
          <p class="sub">{{ $t('Baue eine leuchtende Stadt, züchte Schwärme und zieh mit deinem Koloss durch das Sternsystem Seraph-7. In kurzen Runden, wann immer du Zeit hast.') }}</p>
          <div class="ctas">
            <button type="button" class="cta" @click="startNow"><Sparkles :size="18" /> {{ $t('Kostenlos loslegen') }} <ArrowRight :size="18" class="arr" /></button>
            <button type="button" class="ghost" @click="focusForm('login')">{{ $t('Ich habe schon einen Koloss') }}</button>
          </div>
          <ul class="trust">
            <li><Smartphone :size="14" /> {{ $t('Kein Download nötig') }}</li>
            <li><Ban :size="14" /> {{ $t('Keine Werbung') }}</li>
            <li><Clock :size="14" /> {{ $t('In zwei Minuten startklar') }}</li>
          </ul>
          <div class="stats">
            <div v-for="f in FACTS" :key="f.label"><b>{{ f.n }}</b><span>{{ $t(f.label) }}</span></div>
          </div>
          <p class="live"><span class="dot" /> {{ $t(liveText) }}</p>
        </section>

        <div class="side">
        <TransitionGroup tag="div" name="ev" class="feed fside" aria-hidden="true">
          <div v-for="(e, i) in feed" :key="e.id" :class="['ev', e.c]" :style="{ '--k': i }">{{ $t(e.t) }}</div>
        </TransitionGroup>
        <form class="card" @submit.prevent="submit">
          <div class="seg" role="tablist">
            <button type="button" role="tab" :aria-selected="mode === 'login'" :class="{ on: mode === 'login' }" @click="mode = 'login'">{{ $t('Anmelden') }}</button>
            <button type="button" role="tab" :aria-selected="mode === 'register'" :class="{ on: mode === 'register' }" @click="mode = 'register'">{{ $t('Registrieren') }}</button>
          </div>
          <h2>{{ mode === 'login' ? $t('Willkommen zurück, Kommandant') : $t('Dein Koloss wartet') }}</h2>
          <label class="field"><Mail :size="16" /><input v-model="email" type="email" :placeholder="$t('E-Mail')" :aria-label="$t('E-Mail')" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" enterkeyhint="next" required /></label>
          <label class="field"><Lock :size="16" />
            <input v-model="password" :type="showPw ? 'text' : 'password'" :placeholder="$t('Passwort (mind. 6 Zeichen)')"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" minlength="6" required :aria-label="$t('Passwort')" enterkeyhint="go" @keydown="capsCheck" @keyup="capsCheck" @blur="capsOn = false" />
            <button type="button" class="eye" :aria-pressed="showPw" :title="showPw ? $t('Passwort verbergen') : $t('Passwort zeigen')" @click="showPw = !showPw"><EyeOff v-if="showPw" :size="16" /><Eye v-else :size="16" /></button>
          </label>
          <label v-if="mode === 'register'" class="agree"><input v-model="agree" type="checkbox" data-testid="agree" /><span>{{ $t('Ich bin mindestens 16 Jahre alt und akzeptiere die') }} <a href="#nutzung" @click.prevent="openLegal('nutzung')">{{ $t('Nutzungsbedingungen') }}</a> {{ $t('und die') }} <a href="#datenschutz" @click.prevent="openLegal('datenschutz')">{{ $t('Datenschutzerklärung') }}</a>.</span></label>
          <p v-if="capsOn" class="info" role="status">{{ $t('Die Feststelltaste ist an.') }}</p>
          <p v-if="error" class="err" role="alert">{{ error }}</p>
          <p v-if="info" class="info" role="status">{{ info }}</p>
          <button type="submit" class="primary" :disabled="busy">{{ mode === 'login' ? $t('Anmelden') : $t('Konto erstellen und loslegen') }}</button>
          <div class="or"><span>{{ $t('oder') }}</span></div>
          <button type="button" class="google" :disabled="busy" @click="google">
            <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
            {{ $t('Mit Google fortfahren') }}
          </button>
          <p class="links">
            <a href="#" @click.prevent="mode = mode === 'login' ? 'register' : 'login'">{{ mode === 'login' ? $t('Neues Konto erstellen') : $t('Ich habe schon ein Konto') }}</a>
            <a v-if="mode === 'login'" href="#" @click.prevent="reset">{{ $t('Passwort vergessen?') }}</a>
          </p>
        </form>
        </div>
      </main>
      <a class="more" href="#ablauf" :aria-label="$t('Mehr entdecken')"><span>{{ $t('Mehr entdecken') }}</span><ChevronDown :size="18" /></a>
    </section>

    <section id="ablauf" class="loop rv">
      <h2 class="sec rvk">{{ $t('So spielst du') }}</h2>
      <div class="loopgrid">
        <article v-for="(s, i) in LOOP" :key="s.title" class="step rvk" :style="{ '--d': i * 110 + 'ms' }">
          <div class="pic"><img :src="picsReady ? s.img : undefined" :alt="$t(s.alt)" width="1280" height="720" loading="lazy" decoding="async" /><span class="num">{{ i + 1 }}</span></div>
          <h3><component :is="s.icon" :size="18" /> {{ $t(s.title) }}</h3>
          <p>{{ $t(s.text) }}</p>
        </article>
      </div>
    </section>

    <section class="crew rv" :aria-label="$t('Kommandanten, Uralte und dein Wal')">
      <h2 class="sec rvk">{{ $t('Dein Team und deine Gegner') }}</h2>
      <div class="crewgrid">
        <article class="ccard rvk" style="--d: 0ms">
          <div class="faces">
            <figure v-for="h in HERO_LIST" :key="h.key" :style="{ '--hc': h.color }"><img :src="picsReady ? `/img/heroes/${h.key}.webp` : undefined" :alt="h.name" width="160" height="160" loading="lazy" decoding="async" /></figure>
          </div>
          <h3>{{ $t('Kommandanten') }}</h3>
          <p>{{ $t('Heuere Kommandanten an. Jeder stärkt deine Flotte auf eigene Art.') }}</p>
          <ul class="roles"><li v-for="h in HERO_LIST" :key="h.key" :style="{ '--hc': h.color }"><b>{{ h.name }}</b><small>{{ $t(h.role) }}</small></li></ul>
        </article>
        <article class="ccard rvk" style="--d: 110ms">
          <div class="faces boss">
            <figure v-for="b in BOSS_LIST" :key="b.key"><img :src="picsReady ? `/img/boss/${b.key}.webp` : undefined" :alt="b.name" width="160" height="160" loading="lazy" decoding="async" /><figcaption>{{ b.name }}</figcaption></figure>
          </div>
          <h3>{{ $t('Die Uralten') }}</h3>
          <p>{{ $t('Gewaltige Kolosse aus der Urzeit. Allein hast du keine Chance, mit deiner Herde schon.') }}</p>
        </article>
        <article class="ccard wide rvk" style="--d: 220ms">
          <div class="whale"><img :src="picsReady ? '/shots/stadt.webp' : undefined" :alt="$t('Die 3D-Stadt auf dem Rücken eines Sternenwals')" width="1280" height="720" loading="lazy" decoding="async" /></div>
          <h3>{{ $t('Dein Sternenwal') }}</h3>
          <p>{{ $t('Ein lebendiger Koloss trägt deine Stadt. Er wächst mit dir durch 20 Stufen.') }}</p>
        </article>
      </div>
    </section>

    <section class="first rv" :aria-label="$t('Deine erste Stunde')">
      <h2 class="sec rvk">{{ $t('Deine erste Stunde') }}</h2>
      <ol class="fh">
        <li v-for="(f, i) in FIRST_HOUR" :key="f.when" class="rvk" :style="{ '--d': i * 100 + 'ms' }"><small>{{ $t(f.when) }}</small><b>{{ $t(f.title) }}</b><span>{{ $t(f.text) }}</span></li>
      </ol>
    </section>
    <section class="mid rv">
      <ul class="feats">
        <li v-for="(f, i) in FEATURES" :key="f.title" class="rvk" :style="{ '--d': i * 80 + 'ms' }"><span class="fi"><component :is="f.icon" :size="18" /></span><div><b>{{ $t(f.title) }}</b><small>{{ $t(f.text) }}</small></div></li>
      </ul>
      <div id="neu" class="news rvk" style="--d: 200ms">
        <div class="nh"><span class="nb">{{ $t('NEU') }}</span><b>{{ $t(`Version ${latest.version}`) }}</b><small>{{ dateDe(latest.date) }}</small></div>
        <ul><li v-for="(it, i) in latest.items.slice(0, 3)" :key="i">{{ $t(it) }}</li></ul>
      </div>
    </section>

    <section class="fair rv" :aria-label="$t('Unser Versprechen')">
      <h2 class="sec rvk">{{ $t('Unser Versprechen') }}</h2>
      <div class="fairgrid">
        <div v-for="(p, i) in PLEDGES" :key="p.title" class="pledge rvk" :style="{ '--d': i * 100 + 'ms' }"><span class="fi"><component :is="p.icon" :size="19" /></span><b>{{ $t(p.title) }}</b><span>{{ $t(p.text) }}</span></div>
      </div>
    </section>

    <section class="shots rv" :aria-label="$t('Bilder aus dem Spiel')">
      <h2 class="sec rvk">{{ $t('So sieht es aus') }}</h2>
      <div class="stripwrap rvk">
      <button type="button" class="sarrow l" :aria-label="$t('Zurück')" @click="scrollStrip(-1)">‹</button>
      <button type="button" class="sarrow r" :aria-label="$t('Weiter')" @click="scrollStrip(1)">›</button>
      <div ref="stripEl" class="strip" tabindex="0" role="group" :aria-label="$t('Bilder aus dem Spiel')">
        <figure v-for="x in SHOTS" :key="x.src + x.title"><img :src="picsReady ? x.src : undefined" :alt="$t(x.alt)" :width="x.w" :height="x.h" loading="lazy" decoding="async" /><figcaption>{{ $t(x.title) }}</figcaption></figure>
      </div>
      </div>
    </section>

    <section class="faq rv" :aria-label="$t('Häufige Fragen')">
      <h2 class="sec rvk">{{ $t('Häufige Fragen') }}</h2>
      <div class="faqlist rvk">
        <details v-for="q in FAQ" :key="q.q"><summary>{{ $t(q.q) }}<Plus :size="18" class="pl" aria-hidden="true" /></summary><p>{{ $t(q.a) }}</p></details>
      </div>
    </section>

    <section class="final rv">
      <h2 class="rvk">{{ $t('Dein Koloss wartet schon.') }}</h2>
      <p class="rvk" style="--d: 80ms">{{ $t('In zwei Minuten startklar, ohne Download. Dein Wal schlüpft sofort.') }}</p>
      <button type="button" class="cta rvk" style="--d: 160ms" @click="startNow"><Sparkles :size="18" /> {{ $t('Jetzt kostenlos loslegen') }} <ArrowRight :size="18" class="arr" /></button>
    </section>

    <div class="marquee" aria-hidden="true"><div class="track"><span v-for="(t, i) in [...TICKER, ...TICKER]" :key="i">{{ $t(t) }}</span></div></div>
    <p class="promise">{{ $t('Kostenlos spielbar · ohne Pay-to-Win · ein Spiel für Zwischendurch') }}</p>
    <footer class="foot"><p class="coffee">{{ $t('Kolossmark ist kostenlos und werbefrei. Wenn es dir gefällt:') }}<br /><DonateLink /></p>{{ $t('Community-Projekt in Entwicklung · Spielstände können in der Alpha zurückgesetzt werden') }} · <a class="newslink" href="/neu/">{{ $t('Was ist neu') }}</a><br /><LegalLinks /></footer>

    <div :class="['stickycta', { on: stickyOn }]"><button type="button" class="cta sm" :tabindex="stickyOn ? 0 : -1" @click="startNow"><Sparkles :size="16" /> {{ $t('Kostenlos loslegen') }}</button></div>
  </div>
</template>

<style scoped>
/* In der Kopfzeile vor „Anmelden“ (vorher absolut am Seitenrand: lag bei 1240–1500 px Breite über dem Knopf) */
.herolang { margin-left: auto; backdrop-filter: blur(18px) saturate(1.5); }
.herolang + .hlogin { margin-left: 8px; }
.landing { position: fixed; inset: 0; overflow-y: auto; overflow-x: hidden; color: var(--text); font-family: var(--font); scroll-behavior: smooth;
  background: radial-gradient(ellipse at 70% 30%, rgba(90,50,170,0.35), transparent 60%), radial-gradient(ellipse at 20% 80%, rgba(20,90,170,0.3), transparent 60%), #04050c; }

/* ── Hero: echte Stadt als Bühne ── */
.hero { position: relative; z-index: 2; min-height: 100dvh; display: flex; flex-direction: column; overflow: hidden; }
.bg { position: absolute; inset: 0; pointer-events: none; overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.5) 30%, #000 58%), linear-gradient(180deg, #000 72%, transparent 100%);
  mask-image: linear-gradient(90deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.5) 30%, #000 58%), linear-gradient(180deg, #000 72%, transparent 100%);
  -webkit-mask-composite: source-in; mask-composite: intersect; }
.bg img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 40% 50%; transform: scale(1.12); transform-origin: 58% 52%;
  filter: saturate(1.15) brightness(0.95); animation: kenburns 36s ease-in-out infinite alternate; }
@keyframes kenburns { to { transform: scale(1.22) translateX(-1.5%); } }
.veil { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at 18% 55%, rgba(4,5,12,0.85), transparent 55%), linear-gradient(180deg, rgba(4,5,12,0.55) 0%, transparent 20%); }

.feed { display: grid; gap: 8px; pointer-events: none; }
/* PC: Meldungen in der rechten Spalte direkt über dem Formular. Fester Platz für drei Meldungen, damit nichts springt oder überdeckt. */
.side { display: grid; gap: 12px; min-width: 0; }
.fside { position: relative; height: 128px; align-content: end; }
.fside .ev { max-width: 100%; overflow: hidden; text-overflow: ellipsis; box-sizing: border-box; }
.ftop { display: none; }
@media (max-height: 720px) { .fside { height: 84px; } .fside .ev:nth-child(n+3) { display: none; } }
.ev { justify-self: start; padding: 8px 14px; border-radius: 14px; font-size: 13px; font-weight: 600; color: #eef3ff; white-space: nowrap;
  background: linear-gradient(160deg, rgba(20,26,60,0.78), rgba(8,11,28,0.82)); border: 1px solid var(--line); border-left: 3px solid var(--acc, var(--cyan));
  backdrop-filter: blur(14px) saturate(1.4); -webkit-backdrop-filter: blur(14px) saturate(1.4); box-shadow: 0 12px 30px rgba(0,0,0,0.4);
  opacity: calc(1 - var(--k) * 0.3); transform: scale(calc(1 - var(--k) * 0.04)); transform-origin: left center; transition: opacity .5s, transform .5s cubic-bezier(.2,.8,.3,1); }
.ev.win { --acc: #ff8a7a; } .ev.mint { --acc: #7dffb0; } .ev.gold { --acc: #ffd76a; } .ev.violet { --acc: #b9a8ff; } .ev.pink { --acc: #ff8ae0; } .ev.cyan { --acc: #7fe3ff; }
.ev-enter-from { opacity: 0; transform: translateY(-14px) scale(0.92); }
.ev-leave-to { opacity: 0; transform: translateY(10px); }
.ev-leave-active { position: absolute; }
.ev-move { transition: transform .5s cubic-bezier(.2,.8,.3,1); }

.brand { position: relative; z-index: 4; display: flex; align-items: center; gap: 10px; padding: 22px 32px 0; max-width: 1240px; width: 100%; margin: 0 auto; box-sizing: border-box; }
.logo { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; font-family: var(--display); font-weight: 800; color: #06081a;
  background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 18px rgba(169,155,255,0.5); }
.word { font-family: var(--display); font-weight: 700; letter-spacing: 4px; font-size: 15px; }
.alpha { white-space: nowrap; font-size: 11px; color: #ffd0f4; padding: 2px 9px; border-radius: 999px; border: 1px solid rgba(255,138,224,0.45); background: rgba(122,42,106,0.35); }
.hlogin { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px !important; border-radius: 12px !important; font-weight: 600; font-size: 13px;
  background: rgba(20,26,60,0.55) !important; border: 1px solid var(--line-strong) !important; backdrop-filter: blur(12px); }

.layout { position: relative; z-index: 4; flex: 1; display: grid; grid-template-columns: minmax(0, 580px) 380px; justify-content: space-between; align-items: center; gap: 40px;
  padding: 32px 32px 56px; max-width: 1240px; width: 100%; margin: 0 auto; box-sizing: border-box; }
.invited { margin: 0 0 14px; padding: 9px 14px; border-radius: 14px; font-size: 14px; line-height: 1.45; color: #dfffee; max-width: 520px;
  background: linear-gradient(120deg, rgba(40,120,80,0.4), rgba(20,40,60,0.5)); border: 1px solid rgba(125,255,176,0.5); box-shadow: 0 0 22px rgba(125,255,176,0.18); backdrop-filter: blur(10px); }
.invited b { color: var(--mint); }
.eyebrow { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 16px; }
.eyebrow span { font-size: 11.5px; font-weight: 600; letter-spacing: 0.4px; padding: 4px 10px; border-radius: 999px; color: #d8f6ff; background: rgba(127,227,255,0.1); border: 1px solid rgba(127,227,255,0.3); }
.pitch h1 { font-family: var(--display); font-size: clamp(32px, 4.4vw, 58px); line-height: 1.04; margin: 0 0 16px; letter-spacing: -0.8px; text-shadow: 0 6px 30px rgba(0,0,0,0.6); }
.pitch h1 em { font-style: normal; background: linear-gradient(90deg, #7fe3ff, #a99bff 50%, #ff9be6, #7fe3ff); background-size: 200% auto; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shimmer2 6s linear infinite; }
.sub { margin: 0 0 24px; font-size: 16px; line-height: 1.6; color: #d0d8f2; max-width: 500px; text-shadow: 0 2px 14px rgba(0,0,0,0.7); }
.ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 26px; }
.cta { display: inline-flex; align-items: center; gap: 8px; padding: 14px 26px; border-radius: 16px; border: none; font: 700 16px var(--font); color: #06081a; cursor: pointer; position: relative; overflow: hidden;
  background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 12px 34px rgba(140,160,255,0.42), 0 0 0 0 rgba(160,170,255,0.5); animation: ctapulse 2.8s ease-in-out infinite;
  transition: transform .25s cubic-bezier(.2,.8,.3,1); }
.cta:hover { transform: translateY(-2px); }
.cta::after { content: ''; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.5) 50%, transparent 70%); transform: translateX(-120%); animation: ctashine 3.6s ease-in-out infinite; }
.ghost { padding: 13px 18px !important; border-radius: 16px !important; font-weight: 600; font-size: 14px; color: #e3eaff; background: rgba(20,26,60,0.5) !important; border: 1px solid var(--line-strong) !important; backdrop-filter: blur(10px); }
.stats { display: grid; grid-template-columns: repeat(4, auto); justify-content: start; gap: 8px 26px; margin: 0 0 18px; }
.stats div { display: grid; line-height: 1.05; }
.stats b { font: 700 30px var(--display); background: linear-gradient(90deg, #7fe3ff, #a99bff 60%, #ff9be6); -webkit-background-clip: text; background-clip: text; color: transparent; }
.stats span { font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; color: #aab6dd; }
.live { display: inline-flex; align-items: center; gap: 8px; max-width: 540px; margin: 0; padding: 7px 12px; border-radius: 12px; font-size: 12.5px; color: #cfe0ff; background: rgba(8,12,30,0.55); border: 1px solid var(--line); backdrop-filter: blur(10px); }
.live .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #7dffb0; box-shadow: 0 0 10px #7dffb0; animation: nbpulse 1.6s ease-in-out infinite; }
.more { position: relative; z-index: 4; align-self: center; display: grid; justify-items: center; gap: 2px; margin: -40px 0 18px; font-size: 12px; color: #aab6dd; text-decoration: none; animation: bob 2.4s ease-in-out infinite; }
@keyframes bob { 50% { transform: translateY(5px); } }

/* ── Formular ── */
.card { box-sizing: border-box; width: 100%; min-width: 0; display: grid; gap: 12px; padding: 22px; border-radius: 22px; background: linear-gradient(160deg, rgba(22,28,64,0.82), rgba(8,11,28,0.9)); border: 1px solid var(--line-strong);
  backdrop-filter: blur(22px) saturate(1.5); -webkit-backdrop-filter: blur(22px) saturate(1.5); box-shadow: 0 24px 70px rgba(0,0,0,0.55), 0 0 60px rgba(130,110,255,0.16), inset 0 1px 0 rgba(255,255,255,0.08);
  animation: rise .9s .2s cubic-bezier(.2,.8,.3,1) both; }
.card h2 { margin: 2px 0 0; font-family: var(--display); font-size: 19px; }
.seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 14px; background: rgba(4,6,18,0.6); border: 1px solid var(--line); }
.seg button { padding: 8px !important; border-radius: 11px !important; font-weight: 600; font-size: 13px; background: transparent !important; border-color: transparent !important; box-shadow: none !important; color: var(--muted); }
.seg button.on { color: #06081a; background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6) !important; }
.field { display: flex; align-items: center; gap: 9px; padding: 0 12px; border-radius: 13px; background: rgba(4,6,18,0.65); border: 1px solid var(--line); color: var(--muted); transition: border-color .2s, box-shadow .2s; }
.field:focus-within { border-color: rgba(127,227,255,0.7); box-shadow: 0 0 0 3px rgba(127,227,255,0.15); color: var(--cyan); }
.field input { flex: 1; min-width: 0; width: 100%; padding: 12px 0; border: none !important; outline: none; background: transparent !important; color: var(--text); font-size: 15px; box-shadow: none !important; }
.eye { padding: 4px !important; background: none !important; border: none !important; box-shadow: none !important; color: var(--muted); display: grid; place-items: center; }
.primary { position: relative; overflow: hidden; padding: 12px !important; border-radius: 13px !important; font-weight: 700; font-size: 15px; color: #06081a !important; border: none !important;
  background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6) !important; box-shadow: 0 10px 28px rgba(140,160,255,0.35) !important; }
.primary::after { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 25%, rgba(255,255,255,0.45) 50%, transparent 75%); transform: translateX(-120%); animation: shine 3.6s 1.5s ease-in-out infinite; }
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

/* ── Abschnitte darunter ── */
.loop, .mid, .shots, .final { position: relative; z-index: 2; max-width: 1240px; margin: 0 auto; padding: 28px 32px; box-sizing: border-box; }
.sec { margin: 0 0 14px; font: 700 13px var(--font); letter-spacing: 1.4px; text-transform: uppercase; color: #aab6dd; }
.loopgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
.step { border-radius: 20px; overflow: hidden; background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line);
  box-shadow: 0 18px 50px rgba(0,0,0,0.45); transition: transform .35s cubic-bezier(.2,.8,.3,1), box-shadow .35s, border-color .35s; }
.step:hover { transform: translateY(-4px); border-color: rgba(170,200,255,0.45); box-shadow: 0 22px 56px rgba(0,0,0,0.5), 0 0 30px rgba(127,227,255,0.12); }
.pic { position: relative; aspect-ratio: 16 / 9; overflow: hidden; }
.pic img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .8s cubic-bezier(.2,.8,.3,1); }
.step:hover .pic img { transform: scale(1.06); }
.pic::after { content: ''; position: absolute; inset: 0; background: linear-gradient(0deg, rgba(8,11,28,0.9), transparent 55%); }
.num { position: absolute; z-index: 1; left: 14px; bottom: 10px; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font: 800 16px var(--display); color: #06081a;
  background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 18px rgba(169,155,255,0.6); }
.step h3 { display: flex; align-items: center; gap: 8px; margin: 12px 16px 4px; font: 700 17px var(--display); }
.step h3 svg { color: var(--cyan); }
.step p { margin: 0 16px 16px; font-size: 13.5px; line-height: 1.5; color: #c3cce8; }
.mid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 18px; align-items: start; }
.feats { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.feats li { display: flex; gap: 10px; align-items: flex-start; padding: 12px 13px; border-radius: 16px; background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.6)); border: 1px solid var(--line);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); transition: transform .3s cubic-bezier(.2,.8,.3,1), border-color .3s, box-shadow .3s; }
.feats li:hover { transform: translateY(-3px); border-color: rgba(170,200,255,0.5); box-shadow: 0 14px 30px rgba(0,0,0,0.4), 0 0 24px rgba(127,227,255,0.12); }
.feats b { display: block; font-size: 13.5px; margin-bottom: 2px; }
.feats small { font-size: 12px; color: var(--muted); line-height: 1.4; }
.fi { flex: 0 0 auto; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--cyan); background: rgba(127,227,255,0.12); border: 1px solid rgba(127,227,255,0.3); }
.news { padding: 12px 16px; border-radius: 16px; border: 1px solid rgba(255,215,106,0.32); background: linear-gradient(160deg, rgba(40,32,80,0.5), rgba(10,14,36,0.55)); backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(0,0,0,0.3); }
.nh { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.nh b { font-family: var(--display); color: #fff; }
.nh small { margin-left: auto; color: #aab6dd; }
.nb { padding: 2px 8px; border-radius: 999px; font: 800 10px var(--font); letter-spacing: 0.8px; color: #1a1204; background: linear-gradient(135deg, #ffe08a, #ffb020); animation: nbpulse 2s ease-in-out infinite; }
.news ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; }
.news li { font-size: 12.5px; line-height: 1.4; color: #d3dbf5; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.first { position: relative; z-index: 2; max-width: 1240px; margin: 0 auto; padding: 8px 32px 20px; box-sizing: border-box; }
.fh { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 0; padding: 0; list-style: none; }
.fh li { display: grid; gap: 4px; padding: 14px 16px; border-radius: 16px; border: 1px solid var(--line); background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); }
.fh small { font: 700 11px var(--font); letter-spacing: 1.2px; text-transform: uppercase; color: var(--gold, #ffd76a); }
.fh b { font: 700 16px var(--display); } .fh span { font-size: 13px; line-height: 1.5; color: #c3cce8; }
.stripwrap { position: relative; }
.stripwrap::after { content: ''; position: absolute; top: 0; right: 0; bottom: 8px; width: 40px; pointer-events: none; background: linear-gradient(90deg, transparent, rgba(4,5,12,0.8)); border-radius: 0 16px 16px 0; }
.sarrow { position: absolute; z-index: 3; top: calc(50% - 22px); width: 38px; height: 44px; padding: 0 !important; border-radius: 12px; font-size: 24px; line-height: 1; background: rgba(8,11,28,0.78) !important; border: 1px solid rgba(150,180,255,0.35) !important; color: #fff; }
.sarrow.l { left: 6px; } .sarrow.r { right: 6px; }
.strip { scroll-padding: 0 14px; } .strip:focus-visible { outline: 2px solid var(--cyan, #7fe3ff); outline-offset: 3px; border-radius: 12px; }
.strip { display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 8px; -webkit-overflow-scrolling: touch; }
.strip::-webkit-scrollbar { height: 6px; } .strip::-webkit-scrollbar-thumb { background: rgba(150,180,255,0.3); border-radius: 3px; }
.strip figure { position: relative; flex: none; margin: 0; scroll-snap-align: start; border-radius: 16px; overflow: hidden; border: 1px solid rgba(150,180,255,0.25); box-shadow: 0 12px 30px rgba(0,0,0,0.4); transition: transform .3s cubic-bezier(.2,.8,.3,1), box-shadow .3s; }
.strip figure:hover { transform: translateY(-3px); box-shadow: 0 16px 36px rgba(0,0,0,0.5), 0 0 26px rgba(127,227,255,0.18); }
.strip img { display: block; height: 220px; width: auto; max-width: none; background: #0a0d24; }
.strip figcaption { position: absolute; left: 0; right: 0; bottom: 0; padding: 22px 12px 8px; font: 700 12.5px var(--display); color: #fff; background: linear-gradient(0deg, rgba(4,5,18,0.85), transparent); }
.final { margin-top: 10px; text-align: center; display: grid; justify-items: center; gap: 10px; padding: 46px 24px; border-radius: 26px; max-width: 900px;
  background: radial-gradient(ellipse at 50% 0%, rgba(127,227,255,0.16), transparent 65%), linear-gradient(160deg, rgba(30,24,80,0.6), rgba(8,11,28,0.7)); border: 1px solid var(--line-strong); box-shadow: 0 24px 70px rgba(0,0,0,0.45); }
.final h2 { margin: 0; font: 700 clamp(24px, 3vw, 34px) var(--display); }
.final p { margin: 0 0 8px; color: #c8d0ec; font-size: 14.5px; }

.marquee { position: relative; z-index: 2; overflow: hidden; margin: 28px 0 0; padding: 7px 0; border-block: 1px solid rgba(150,180,255,0.14); background: rgba(8,12,30,0.35);
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent); mask-image: linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent); }
.track { display: flex; width: max-content; gap: 34px; animation: scrollx 40s linear infinite; }
.track span { white-space: nowrap; font-size: 12.5px; letter-spacing: 0.6px; color: #c8d6ff; }
.promise { position: relative; z-index: 2; margin: 0; padding: 8px 16px 0; text-align: center; font-size: 12px; letter-spacing: 0.4px; color: #bdf4ff; opacity: 0.85; }
.foot .newslink { color: rgba(190,220,255,0.8); }
.foot .coffee { margin: 0 0 14px; font-size: 12.5px; color: rgba(220,226,255,0.72); line-height: 2; }
.foot { position: relative; z-index: 2; text-align: center; font-size: 11.5px; color: rgba(200,210,255,0.5); padding: 6px 16px 18px; }

/* ── Himmel ── */
.sky { position: fixed; inset: 0; z-index: 1; pointer-events: none; overflow: hidden; }
.st { position: absolute; border-radius: 50%; background: #dfe8ff; box-shadow: 0 0 6px rgba(190,210,255,0.8); animation: twinkle 4s ease-in-out infinite; }
.blob { position: absolute; width: 46vmax; height: 46vmax; border-radius: 50%; filter: blur(70px); opacity: 0.3; mix-blend-mode: screen; }
.b1 { left: -12vmax; top: -10vmax; background: radial-gradient(circle, #5a3ad8, transparent 65%); animation: drift1 26s ease-in-out infinite alternate; }
.b2 { right: -14vmax; top: 18vh; background: radial-gradient(circle, #1a8ad0, transparent 65%); animation: drift2 32s ease-in-out infinite alternate; }
.b3 { left: 28vw; bottom: -22vmax; background: radial-gradient(circle, #d04aa8, transparent 65%); opacity: 0.22; animation: drift1 38s ease-in-out infinite alternate-reverse; }
.shoot { position: absolute; width: 140px; height: 2px; border-radius: 2px; background: linear-gradient(90deg, rgba(255,255,255,0), #fff); opacity: 0; transform: rotate(28deg); }
.s1 { left: 12%; top: 14%; animation: shoot 9s 2s linear infinite; }
.s2 { left: 48%; top: 6%; animation: shoot 13s 7s linear infinite; }

/* ── Einstieg: Text und Karten steigen nacheinander auf ── */
.eyebrow, .pitch h1, .sub, .ctas, .stats, .live { animation: rise .8s cubic-bezier(.2,.8,.3,1) both; }
.pitch h1 { animation-delay: .05s; } .sub { animation-delay: .12s; } .ctas { animation-delay: .2s; } .stats { animation-delay: .28s; } .live { animation-delay: .36s; }
.pitch h1 em { animation: shimmer2 6s linear infinite; }
@keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes shine { 60%, 100% { transform: translateX(120%); } }
@keyframes ctapulse { 50% { box-shadow: 0 14px 40px rgba(140,160,255,0.6), 0 0 0 10px rgba(160,170,255,0); } }
@keyframes ctashine { 55%, 100% { transform: translateX(120%); } }
@keyframes nbpulse { 50% { box-shadow: 0 0 14px rgba(255,200,80,0.7); } }
@keyframes twinkle { 0%, 100% { transform: scale(0.7); filter: brightness(0.7); } 50% { transform: scale(1.25); filter: brightness(1.4); } }
@keyframes drift1 { to { transform: translate(8vmax, 6vmax) scale(1.12); } }
@keyframes drift2 { to { transform: translate(-7vmax, -5vmax) scale(1.1); } }
@keyframes shoot { 0% { opacity: 0; transform: translate(0, 0) rotate(28deg); } 3% { opacity: 1; } 9% { opacity: 0; transform: translate(320px, 170px) rotate(28deg); } 100% { opacity: 0; transform: translate(320px, 170px) rotate(28deg); } }
@keyframes shimmer2 { to { background-position: 200% center; } }
@keyframes scrollx { to { transform: translateX(-50%); } }

@media (max-width: 900px) { .fh { grid-template-columns: 1fr; } .first { padding: 4px 16px 14px; } .sarrow { display: none; } }
@media (max-width: 1100px) { .loopgrid { grid-template-columns: 1fr 1fr; } .loopgrid .step:last-child { grid-column: span 2; } }

/* Handy hoch: Stadtbild oben, darunter Titel, Knopf, Formular */
@media (max-width: 900px) {
  .hero { min-height: 0; }
  .bg { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 45%, transparent 82%); mask-image: linear-gradient(180deg, #000 0%, #000 45%, transparent 82%); -webkit-mask-composite: source-over; mask-composite: add; bottom: auto; height: 62vh; }
  .bg img { inset: auto; left: 50%; top: 4vh; width: 170%; height: auto; object-fit: fill; transform: translateX(-42%) scale(1.02); transform-origin: 50% 50%; animation: kenburnsM 30s ease-in-out infinite alternate; }
  @keyframes kenburnsM { to { transform: translateX(-50%) scale(1.1); } }
  .alpha { font-size: 10px; padding: 2px 7px; }
  .veil { background: linear-gradient(180deg, rgba(4,5,12,0.5) 0%, transparent 18%, transparent 30%, rgba(4,5,12,0.75) 52%, #04050c 70%); }
  .ftop { display: grid; position: absolute; z-index: 3; left: 16px; right: 16px; top: 64px; width: auto; }
  .fside { display: none; }
  .ev { font-size: 12px; padding: 6px 11px; }
  .ev:not(:first-child) { display: none; }
  .brand { padding: 14px 16px 0; }
  .word { letter-spacing: 3px; font-size: 13px; }
  .hlogin { padding: 6px 11px !important; font-size: 12.5px; }
  .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 30vh 16px 8px; }
  .pitch h1 { font-size: clamp(28px, 8.4vw, 38px); }
  .sub { font-size: 14.5px; margin-bottom: 18px; }
  .ctas { margin-bottom: 18px; }
  .cta { flex: 1 1 100%; justify-content: center; }
  .ghost { flex: 1 1 100%; }
  .stats { grid-template-columns: repeat(4, 1fr); gap: 8px 10px; }
  .stats b { font-size: 22px; } .stats span { font-size: 10px; }
  .card { padding: 18px; }
  .more { display: none; }
  .loop, .mid, .shots { padding: 18px 16px; }
  .final { margin: 10px 16px 0; padding: 32px 18px; }
  .loopgrid, .mid { grid-template-columns: 1fr; }
  .loopgrid .step:last-child { grid-column: auto; }
  .feats { grid-template-columns: 1fr; }
  .strip img { height: 170px; }
}
/* Handy quer: kompakt, Formular neben dem Text */
@media (max-height: 520px) and (orientation: landscape) {
  .hero { min-height: 0; }
  .layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; padding: 10px 18px 20px; }
  .bg { height: 100%; }
  .feed, .fside, .more, .eyebrow, .stats { display: none; }
  .pitch h1 { margin: 0 0 8px; font-size: 26px; }
  .sub { margin-bottom: 10px; font-size: 13px; }
  .ctas { margin-bottom: 10px; }
  .cta { flex: 0 0 auto; padding: 10px 18px; font-size: 14px; }
  .ghost { flex: 0 0 auto; padding: 9px 14px !important; font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) {
  .eyebrow, .pitch h1, .sub, .ctas, .stats, .live, .card, .primary::after, .st, .blob, .shoot, .track, .pitch h1 em, .cta, .cta::after, .nb, .live .dot, .bg img, .more { animation: none; opacity: 1; }
  .shoot { opacity: 0; }
}
/* ══ v0.104 L: Startseite aufgewertet ══ */
.landing :is(button, a, summary, input):focus-visible { outline: 2px solid var(--cyan, #7fe3ff); outline-offset: 2px; }
.hero::after { content: ''; position: absolute; left: 50%; top: -18%; width: 80vw; height: 60vh; transform: translateX(-50%); pointer-events: none; z-index: 1;
  background: radial-gradient(ellipse, rgba(169,155,255,0.15), transparent 65%); }
.brand::after { content: ''; position: absolute; left: 32px; right: 32px; bottom: -12px; height: 1px; background: linear-gradient(90deg, transparent, rgba(150,180,255,0.22), transparent); }
.hlogin { min-height: 40px; margin-left: 8px; flex: none; }
.logo { flex: none; }
.word { white-space: nowrap; }
.herolang { margin-left: auto; }

/* Version-Pille */
.vpill { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px 0 12px; margin: 0 0 14px; border-radius: 999px; font-size: 12px; color: #d8e6ff; text-decoration: none;
  background: linear-gradient(120deg, rgba(255,138,224,0.16), rgba(127,227,255,0.12)); border: 1px solid rgba(255,155,230,0.4); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.1), 0 6px 20px rgba(0,0,0,0.3); transition: border-color .25s, transform .25s cubic-bezier(.2,.8,.3,1); }
.vpill:hover { border-color: rgba(255,185,240,0.7); transform: translateY(-1px); }
.vpill b { color: #fff; font-weight: 700; }
.vdot { width: 7px; height: 7px; border-radius: 50%; background: #ff9be6; box-shadow: 0 0 10px #ff9be6; }
.vsep { width: 1px; height: 12px; background: rgba(255,255,255,0.25); }
.eyebrow { opacity: 0.9; }

/* Hero-Knöpfe: Hauptknopf groß, zweiter Knopf leise */
.cta { min-height: 54px; padding: 16px 30px; font-size: 17px; border-radius: 18px; box-shadow: 0 14px 40px rgba(140,160,255,0.45), inset 0 1px 0 rgba(255,255,255,0.45), 0 0 0 0 rgba(160,170,255,0.5); }
.cta .arr { transition: transform .25s cubic-bezier(.2,.8,.3,1); }
.cta:hover .arr { transform: translateX(4px); }
.cta.sm { min-height: 46px; padding: 12px 20px; font-size: 15px; animation: none; }
.ghost { min-height: 44px; background: transparent !important; border-color: transparent !important; color: #b9c6ea !important; text-decoration: underline; text-decoration-color: rgba(185,198,234,0.35); text-underline-offset: 4px; backdrop-filter: none !important; }
.ghost { box-shadow: none !important; }
.ghost:hover { color: #fff !important; }
.trust { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: -10px 0 22px; padding: 0; list-style: none; font-size: 12.5px; color: #b5c3e8; animation: rise .8s .24s cubic-bezier(.2,.8,.3,1) both; }
.trust li { display: inline-flex; align-items: center; gap: 6px; }
.trust svg { color: var(--mint, #7dffb0); flex: none; }

/* Zahlenleiste als Glas */
.stats { width: fit-content; max-width: 100%; box-sizing: border-box; padding: 12px 6px 12px 18px; gap: 8px 0; border-radius: 18px; border: 1px solid var(--line); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  background: linear-gradient(160deg, rgba(20,26,60,0.5), rgba(8,11,28,0.62)); box-shadow: inset 0 1px 0 rgba(255,255,255,0.07), 0 12px 30px rgba(0,0,0,0.3); }
.stats div { padding: 0 20px; border-left: 1px solid rgba(150,180,255,0.16); }
.stats div:first-child { padding-left: 0; border-left: 0; }

/* Abschnittsüberschriften */
.sec { display: flex; align-items: center; gap: 14px; margin: 0 0 20px; font: 700 clamp(20px, 2.4vw, 28px) var(--display); letter-spacing: -0.3px; text-transform: none; color: #fff; }
.sec::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(150,180,255,0.35), transparent); }
.step, .ccard, .pledge, .fh li, .feats li { box-shadow: 0 18px 50px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.07); }
.step:hover { box-shadow: 0 22px 56px rgba(0,0,0,0.5), 0 0 30px rgba(127,227,255,0.12), inset 0 1px 0 rgba(255,255,255,0.1); }
.num { width: 38px; height: 38px; font-size: 17px; }

/* Team, Uralte, Wal */
.crew, .fair, .faq { position: relative; z-index: 2; max-width: 1240px; margin: 0 auto; padding: 28px 32px; box-sizing: border-box; }
.crewgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.ccard { display: grid; align-content: start; gap: 8px; min-width: 0; padding: 18px; border-radius: 22px; border: 1px solid var(--line); background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); transition: transform .35s cubic-bezier(.2,.8,.3,1), border-color .35s; }
.ccard:hover { transform: translateY(-3px); border-color: rgba(170,200,255,0.45); }
.ccard h3 { margin: 6px 0 0; font: 700 18px var(--display); }
.ccard p { margin: 0; font-size: 13.5px; line-height: 1.5; color: #c3cce8; }
.ccard.wide { grid-column: 1 / -1; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); column-gap: 24px; align-items: center; }
.ccard.wide .whale { grid-row: 1 / 3; }
.faces { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.faces figure { position: relative; margin: 0; }
.faces img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 16px; background: #0a0d24; border: 1px solid color-mix(in srgb, var(--hc, #96b4ff) 55%, transparent); box-shadow: 0 0 22px color-mix(in srgb, var(--hc, #96b4ff) 28%, transparent); }
.faces.boss figure img { border-color: rgba(255,170,150,0.4); box-shadow: 0 0 22px rgba(255,120,100,0.16); }
.faces.boss figcaption { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 6px 6px; border-radius: 0 0 16px 16px; font: 700 10.5px/1.2 var(--display); text-align: center; color: #fff; background: linear-gradient(0deg, rgba(4,5,18,0.9), transparent); }
.roles { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; margin: 4px 0 0; padding: 0; list-style: none; }
.roles li { display: grid; padding-left: 9px; border-left: 2px solid var(--hc, var(--cyan)); line-height: 1.25; }
.roles b { font-size: 13px; } .roles small { font-size: 11.5px; color: var(--muted); }
.whale { border-radius: 16px; overflow: hidden; border: 1px solid rgba(150,180,255,0.25); }
.whale img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; background: #0a0d24; }

/* Versprechen */
.fairgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.pledge { display: grid; gap: 6px; align-content: start; padding: 18px; border-radius: 18px; border: 1px solid rgba(125,255,176,0.28); background: linear-gradient(160deg, rgba(20,60,50,0.34), rgba(8,11,28,0.7)); }
.pledge .fi { color: var(--mint, #7dffb0); background: rgba(125,255,176,0.12); border-color: rgba(125,255,176,0.35); }
.pledge b { font: 700 16px var(--display); margin-top: 4px; }
.pledge > span:last-child { font-size: 13px; line-height: 1.5; color: #c3cce8; }

/* Galerie */
.sarrow { width: 44px; height: 48px; top: calc(50% - 24px); }

/* FAQ */
.faqlist { display: grid; gap: 10px; max-width: 860px; }
.faqlist details { border-radius: 16px; border: 1px solid var(--line); background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.65)); box-shadow: inset 0 1px 0 rgba(255,255,255,0.06); transition: border-color .3s; }
.faqlist details[open] { border-color: rgba(127,227,255,0.4); }
.faqlist summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 52px; padding: 0 16px; font: 600 15px var(--font); cursor: pointer; list-style: none; }
.faqlist summary::-webkit-details-marker { display: none; }
.faqlist .pl { flex: none; color: var(--cyan); transition: transform .3s cubic-bezier(.2,.8,.3,1); }
.faqlist details[open] .pl { transform: rotate(45deg); }
.faqlist p { margin: 0; padding: 0 16px 16px; font-size: 13.5px; line-height: 1.6; color: #c3cce8; }

/* Abschluss und Fuß */
.final { overflow: hidden; }
.foot { margin-top: 18px; padding-top: 22px; border-top: 1px solid rgba(150,180,255,0.12); }

/* Mitlaufender Knopf (nur Handy, erscheint, wenn das Formular aus dem Bild ist) */
.stickycta { display: none; }

/* Tippflächen */
.seg button { min-height: 40px; }
.eye { min-width: 40px; min-height: 40px; }
.links a { display: inline-flex; align-items: center; min-height: 40px; }

/* Einblenden beim Scrollen */
.landing:not(.rvoff) .rv:not(.in) .rvk { opacity: 0; }
.rv.in .rvk { animation: rise .75s cubic-bezier(.2,.8,.3,1) var(--d, 0s) backwards; }

@media (max-width: 1100px) { .fairgrid { grid-template-columns: 1fr; } .pledge { grid-template-columns: auto 1fr; column-gap: 12px; } .pledge .fi { grid-row: 1 / 3; } }
@media (max-width: 900px) {
  .ftop { top: 68px; }
  .brand::after { left: 16px; right: 16px; }
  .brand .word { margin-right: 0; }
  .hero::after { display: none; }
  .vpill { margin-bottom: 12px; }
  .trust { margin: -6px 0 16px; gap: 4px 14px; font-size: 12px; }
  .cta { width: 100%; box-sizing: border-box; }
  .stats { width: 100%; padding: 10px 4px 10px 10px; grid-template-columns: repeat(4, 1fr); }
  .stats div { padding: 0 8px; min-width: 0; }
  .stats span { overflow-wrap: anywhere; }
  .crew, .fair, .faq { padding: 18px 16px; }
  .crewgrid { grid-template-columns: 1fr; }
  .ccard.wide { grid-template-columns: 1fr; }
  .ccard.wide .whale { grid-row: auto; }
  .faces.boss { grid-template-columns: 1fr 1fr; }
  .stickycta { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; justify-content: center; padding: 22px 16px calc(10px + env(safe-area-inset-bottom)); pointer-events: none;
    background: linear-gradient(0deg, rgba(4,5,12,0.94), rgba(4,5,12,0)); transform: translateY(110%); opacity: 0; visibility: hidden; transition: transform .35s cubic-bezier(.2,.8,.3,1), opacity .35s, visibility .35s; }
  .stickycta.on { transform: none; opacity: 1; visibility: visible; }
  .stickycta .cta { pointer-events: auto; width: 100%; max-width: 420px; justify-content: center; }
  .foot { padding-bottom: 88px; }
}
/* Akku schonen: auf Handys keine Dauer-Animationen im Hintergrund */
@media (max-width: 900px), (hover: none) {
  .blob, .st, .shoot, .bg img, .cta, .cta::after, .primary::after, .track, .pitch h1 em, .more, .nb { animation: none !important; }
  .shoot { display: none; }
  .sky .st:nth-child(n+22) { display: none; }
  .blob { filter: blur(48px); }
}
@media (max-width: 420px) {
  .word { letter-spacing: 2px; font-size: 12.5px; }
  .brand { gap: 8px; padding-left: 12px; padding-right: 12px; }
  .brand .word { letter-spacing: 1.2px; font-size: 12px; }
  .herolang :deep(.lm-chev) { display: none; }
  .herolang :deep(.lm-btn) { padding: 0 10px !important; }
  .hlogin { margin-left: 4px; padding: 6px 10px !important; }
}
@media (max-width: 345px) { .brand .word { display: none; } }
@media (max-height: 520px) and (orientation: landscape) {
  .vpill, .trust, .stickycta { display: none; }
  .cta { width: auto; min-height: 44px; }
  .sec { font-size: 20px; }
}
@media (prefers-reduced-motion: reduce) { .trust, .rv.in .rvk { animation: none; } .vpill, .cta .arr { transition: none; } }
</style>
