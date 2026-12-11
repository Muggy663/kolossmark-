import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

// Öffentliche Web-Konfiguration (kein Geheimnis, Zugriff wird über Security Rules geregelt).
const app = initializeApp({
  apiKey: 'AIzaSyCY8J75upznAhp_UGtWM1-sktcd2Ws-_Cg',
  authDomain: 'kolossmark.firebaseapp.com',
  projectId: 'kolossmark',
  storageBucket: 'kolossmark.firebasestorage.app',
  messagingSenderId: '135941693324',
  appId: '1:135941693324:web:9c019137f8a3c7b8f380a9',
})

export const auth = getAuth(app)
export const db = getFirestore(app)
const functions = getFunctions(app, 'europe-west3')

// Lokale Entwicklung gegen Emulatoren: `npm run dev:local` (Vite-Modus "emu")
if (import.meta.env.MODE === 'emu') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
}

export const api = {
  joinWorld: httpsCallable<{ name: string; colossusName: string }, { ok: true }>(functions, 'joinWorld'),
  build: httpsCallable<{ building: string }, { ok: true }>(functions, 'build'),
  sync: httpsCallable<void, { ok: true }>(functions, 'sync'),
  buildUnits: httpsCallable<{ unit: string; count: number }, { ok: true }>(functions, 'buildUnits'),
  createHerd: httpsCallable<{ name: string; tag: string; open: boolean; description: string }, { ok: true; herdId: string }>(functions, 'createHerd'),
  joinHerd: httpsCallable<{ herdId: string }, { ok: true; joined: boolean }>(functions, 'joinHerd'),
  respondHerdRequest: httpsCallable<{ herdId: string; uid: string; accept: boolean }, { ok: true }>(functions, 'respondHerdRequest'),
  leaveHerd: httpsCallable<void, { ok: true }>(functions, 'leaveHerd'),
  kickHerdMember: httpsCallable<{ uid: string }, { ok: true }>(functions, 'kickHerdMember'),
  setHerdRole: httpsCallable<{ uid: string; role: string }, { ok: true }>(functions, 'setHerdRole'),
  updateHerd: httpsCallable<{ open?: boolean; description?: string }, { ok: true }>(functions, 'updateHerd'),
  launchFleet: httpsCallable<{ target: string; ships: Record<string, number> }, { ok: true; fleetId: string }>(functions, 'launchFleet'),
}

/** Lesbare Fehlermeldung aus Firebase-Fehlern. */
export function errMsg(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  return m.replace(/^Firebase: /, '').replace(/\s*\(.*\)\.?$/, '')
}
