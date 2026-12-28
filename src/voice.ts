// Sprachausgabe der Figuren (v0.105, Paket p4). Web Speech API (speechSynthesis): kostenlos, kein Server, nichts wird gespeichert.
// Andere Pakete benutzen NUR diese Funktionen (Signaturen bleiben stabil):
//   speakLine(who, text, opts?)  – Figur spricht eine Zeile (mit Einblendung der Figur)
//   stopVoice()                  – laufende Ausgabe beenden
//   speaking                     – Ref: wer gerade spricht (oder null)
// Die Logik (Stimmprofile, Auswahl, Warteschlange) steht testbar in p4voices.ts.
import { ref, shallowRef } from 'vue'
import { lang, t } from './i18n'
import { voiceOn, voiceRate, voiceVolume } from './prefs'
import { CAST } from './shared/storyCast'
import { NARRATOR_ID, SpeechQueue, castIdFor, estimateMs, pickVoice, profileFor, splitSentences, utteranceParams } from './p4voices'

export interface SpeakOpts {
  /** Porträt-Pfad, z. B. /img/cast/iria.webp (sonst aus dem Namen abgeleitet) */
  portrait?: string
  /** Text ist schon übersetzt (sonst wird t() angewendet) */
  translated?: boolean
  /** Ohne Einblendung der Figur (nur Ton) */
  silentStage?: boolean
  /** Hinten anstellen statt die laufende Zeile zu ersetzen */
  queue?: boolean
  /** Auch sprechen, wenn „Sprachausgabe der Figuren“ aus ist (Nutzer hat selbst ▶ gedrückt) */
  force?: boolean
}

export interface Speaking { who: string; text: string; portrait?: string; castId?: string }
export const speaking = ref<Speaking | null>(null)
/** Zählt hoch, sobald die Stimme ein Wort beginnt (Takt für das Leuchten am Bildrand). */
export const speechPulse = ref(0)
/** Stimmen des Geräts (shallowRef: die Browserobjekte dürfen nicht in Proxys verpackt werden). */
export const deviceVoices = shallowRef<SpeechSynthesisVoice[]>([])
export const voiceSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
/** true, solange der Browser (iOS Safari, Chrome) noch keine Nutzergeste gesehen hat. */
export const voiceLocked = ref(voiceSupported)
/** Fenster „Szenen & Stimmen“ */
export const sceneTestOpen = ref(false)

// Höchstes erreichtes Kapitel (vom MissionTracker gesetzt), damit das Szenenfenster Spoiler schützt.
const REACHED = 'km-p4-reached'
export const storyReached = ref((() => { try { return Number(localStorage.getItem(REACHED) ?? 1) || 1 } catch { return 1 } })())
export function setStoryReached(n: number): void {
  if (!(n >= 1) || n === storyReached.value) return
  storyReached.value = n
  try { localStorage.setItem(REACHED, String(n)) } catch { /* privater Modus */ }
}

interface Item { who: string; text: string; castId: string; portrait?: string; silentStage: boolean }
const queue = new SpeechQueue<Item>()
let gen = 0
let timer: ReturnType<typeof setTimeout> | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null

const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null } }
const portraitFor = (castId: string) => (castId === NARRATOR_ID ? undefined : `/img/cast/${castId}.webp`)

function loadVoices() {
  if (!voiceSupported) return
  try { deviceVoices.value = window.speechSynthesis.getVoices() } catch { /* ignorieren */ }
}

/** Welche Gerätestimme würde die Figur in der aktuellen Sprache bekommen? (für Anzeige) */
export function voiceForCast(castId: string): SpeechSynthesisVoice | null {
  return pickVoice(deviceVoices.value, lang.value, profileFor(castId), castId)
}

function unlock() {
  if (!voiceSupported || !voiceLocked.value) return
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
    voiceLocked.value = false
  } catch { /* nächste Geste */ }
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) window.removeEventListener(ev, unlock, true)
}

if (typeof window !== 'undefined' && voiceSupported) {
  loadVoices()
  try { window.speechSynthesis.addEventListener('voiceschanged', loadVoices) } catch { /* alte Browser */ }
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(ev, unlock, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => {
    try { if (document.hidden) window.speechSynthesis.pause(); else window.speechSynthesis.resume() } catch { /* egal */ }
  })
  window.addEventListener('pagehide', () => { try { window.speechSynthesis.cancel() } catch { /* egal */ } })
}

function endItem(myGen: number) {
  if (myGen !== gen) return
  clearTimer()
  queue.finish()
  if (queue.size) { pump(); return }
  // Figur noch kurz stehen lassen, dann ausblenden
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => { if (!queue.current && !queue.size) speaking.value = null }, 700)
}

function speakChunks(item: Item, chunks: string[], myGen: number) {
  const voice = pickVoice(deviceVoices.value, lang.value, profileFor(item.castId), item.castId)
  const prm = utteranceParams(profileFor(item.castId), voiceRate.value, voiceVolume.value)
  let i = 0
  const fallback = (rest: string[]) => { clearTimer(); timer = setTimeout(() => endItem(myGen), estimateMs(rest.join(' '), prm.rate)) }
  if (!voice || prm.volume <= 0) { fallback(chunks); return }
  const next = () => {
    if (myGen !== gen) return
    if (i >= chunks.length) { endItem(myGen); return }
    const text = chunks[i++]
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.pitch = prm.pitch; u.rate = prm.rate; u.volume = prm.volume
    let done = false
    const step = () => { if (done) return; done = true; clearTimer(); next() }
    u.onboundary = () => { if (myGen === gen) speechPulse.value++ }
    u.onstart = () => { if (myGen === gen) speechPulse.value++ }
    u.onend = step
    u.onerror = (e) => {
      if (myGen !== gen) return
      const err = (e as SpeechSynthesisErrorEvent).error
      if (err === 'not-allowed') { voiceLocked.value = true; done = true; fallback([text, ...chunks.slice(i)]); return }
      if (err === 'canceled' || err === 'interrupted') return
      step()
    }
    // Wächter: manche Browser melden das Ende nie
    clearTimer(); timer = setTimeout(step, estimateMs(text, prm.rate) * 2 + 3000)
    try { window.speechSynthesis.speak(u) } catch { step() }
  }
  next()
}

function pump() {
  if (queue.current) return
  const item = queue.start()
  if (!item) return
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null }
  const myGen = gen
  if (!item.silentStage) speaking.value = { who: item.who, text: item.text, portrait: item.portrait, castId: item.castId }
  const chunks = splitSentences(item.text)
  if (!voiceSupported || !chunks.length) { clearTimer(); timer = setTimeout(() => endItem(myGen), estimateMs(item.text, 1)); return }
  speakChunks(item, chunks, myGen)
}

export function speakLine(who: string, text: string, opts: SpeakOpts = {}): void {
  if (!opts.force && !voiceOn.value) return
  const shown = opts.translated ? text : t(text)
  const castId = castIdFor(who, CAST)
  const item: Item = { who, text: shown, castId, portrait: opts.portrait ?? portraitFor(castId), silentStage: !!opts.silentStage }
  if (!opts.queue) {
    gen++; clearTimer()
    try { if (voiceSupported) window.speechSynthesis.cancel() } catch { /* egal */ }
    queue.push(item, true)
  } else queue.push(item, false)
  pump()
}

export function stopVoice(): void {
  gen++
  clearTimer()
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null }
  queue.clear()
  try { if (voiceSupported) window.speechSynthesis.cancel() } catch { /* egal */ }
  speaking.value = null
}
