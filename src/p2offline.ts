// Offline-Hinweis mit Warteschlange (v0.105, Paket p2).
// Ohne Netz werden nur wenige, sichere Server-Aktionen vorgemerkt und beim Wiederkommen nachgereicht.
// Alles andere wird mit einer freundlichen Meldung abgelehnt. Der Server bleibt die Wahrheit:
// Jede nachgereichte Aktion wird dort neu geprüft, und ein Fehler wird dem Spieler gemeldet.
import { ref } from 'vue'

/**
 * Nachreichbar (idempotent oder durch den Server abgesichert):
 * - claim*: Belohnungen abholen. Ein zweiter Aufruf scheitert am Server mit „schon abgeholt“, es wird nie doppelt gezahlt.
 *   (Sperren über die Listen „claimed“ in quests.ts/season.ts und goalClaimed in herds.ts.)
 * NICHT dabei: build und queueBuild (kosten Rohstoffe, ein spätes Nachreichen wäre überraschend), speedUpQueue
 * (auch „Gratis fertig“ läuft darüber und kostet Chronit, wenn die Restzeit über der Grenze liegt), Handel, Angriffe, Flottenbefehle, Käufe.
 */
export const OFFLINE_OK: ReadonlySet<string> = new Set(['claimQuest', 'claimDaily', 'claimCareer', 'claimSeason', 'claimHerdGoal'])

export const MSG_QUEUED = 'Gerade offline: Die Aktion wartet und wird nachgereicht, sobald du wieder online bist.'
export const MSG_QUEUED_DUP = 'Diese Aktion wartet schon auf eine Verbindung.'
export const MSG_QUEUE_FULL = 'Gerade offline und die Warteschlange ist voll. Bitte später erneut versuchen.'
export const MSG_REFUSED = 'Gerade offline, bitte später erneut.'

export interface QueuedAction { name: string; data: unknown; at: number }
export type AddResult = 'queued' | 'duplicate' | 'full' | 'refused'
export interface DrainResult { ok: number; failed: number; expired: number }

export interface QueueOpts { ttlMs?: number; max?: number; now?: () => number; allowed?: ReadonlySet<string>; onChange?: (size: number) => void }

/** Warteschlange ohne Browserbezug (testbar). */
export function createOfflineQueue(o: QueueOpts = {}) {
  const ttl = o.ttlMs ?? 15 * 60_000
  const max = o.max ?? 12
  const now = o.now ?? Date.now
  const allowed = o.allowed ?? OFFLINE_OK
  let items: QueuedAction[] = []
  let draining = false
  const key = (name: string, data: unknown) => name + '|' + JSON.stringify(data ?? {})
  const changed = () => o.onChange?.(items.length)
  return {
    get size() { return items.length },
    get items(): readonly QueuedAction[] { return items },
    add(name: string, data: unknown): AddResult {
      if (!allowed.has(name)) return 'refused'
      if (items.some((x) => key(x.name, x.data) === key(name, data))) return 'duplicate'
      if (items.length >= max) return 'full'
      items.push({ name, data: data ?? {}, at: now() })
      changed()
      return 'queued'
    },
    clear() { items = []; changed() },
    /** Reihenfolge bleibt erhalten. Zu alte Aktionen (Standard 15 min) werden verworfen. Ein Fehler stoppt die übrigen nicht. */
    async drain(run: (a: QueuedAction) => Promise<unknown>, onFail?: (a: QueuedAction, e: unknown) => void): Promise<DrainResult> {
      const res: DrainResult = { ok: 0, failed: 0, expired: 0 }
      if (draining) return res
      draining = true
      try {
        const batch = items
        items = []
        changed()
        for (const a of batch) {
          if (now() - a.at > ttl) { res.expired++; continue }
          try { await run(a); res.ok++ } catch (e) { res.failed++; onFail?.(a, e) }
        }
      } finally { draining = false }
      return res
    },
  }
}

/** Fehler mit lesbarer Meldung, wenn eine Aktion offline nicht läuft (landet in failMsg → Toast). */
export class OfflineError extends Error {
  constructor(public result: AddResult) {
    super(result === 'queued' ? MSG_QUEUED : result === 'duplicate' ? MSG_QUEUED_DUP : result === 'full' ? MSG_QUEUE_FULL : MSG_REFUSED)
    this.name = 'OfflineError'
  }
}

// ── Browser-Anbindung ──
/** Online-Zustand (navigator.onLine, plus online/offline-Ereignisse). */
export const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine !== false)
/** Anzahl wartender Aktionen für die Leiste. */
export const pending = ref(0)
const queue = createOfflineQueue({ onChange: (n) => { pending.value = n } })

type Runner = (data?: unknown) => Promise<unknown>
const runners = new Map<string, Runner>()
let failReporter: ((e: unknown) => void) | null = null
let doneReporter: ((r: DrainResult) => void) | null = null

/** firebase.ts meldet hier jede Callable an (ohne Offline-Sperre). */
export function registerReplay(name: string, run: Runner) { if (OFFLINE_OK.has(name)) runners.set(name, run) }
/** Wie Fehler und Ergebnis nachgereichter Aktionen angezeigt werden (kommt aus firebase.ts / toast). */
export function setReplayReporters(onFail: (e: unknown) => void, onDone: (r: DrainResult) => void) { failReporter = onFail; doneReporter = onDone }

/** Vor jedem Server-Aufruf: ist das Gerät offline, wird vorgemerkt oder abgelehnt (wirft immer), sonst passiert nichts. */
export function offlineGate(name: string, data: unknown) {
  if (online.value) return
  throw new OfflineError(queue.add(name, data))
}

export async function replayPending(): Promise<DrainResult> {
  const r = await queue.drain(
    (a) => { const run = runners.get(a.name); return run ? run(a.data) : Promise.reject(new Error('Unbekannte Aktion.')) },
    (_a, e) => failReporter?.(e),
  )
  if (r.ok + r.failed + r.expired > 0) doneReporter?.(r)
  return r
}

let wired = false
export function initOffline() {
  if (wired || typeof window === 'undefined') return
  wired = true
  window.addEventListener('offline', () => { online.value = false })
  window.addEventListener('online', () => { online.value = true; void replayPending() })
}
initOffline()
