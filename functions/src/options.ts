// Globale Optionen für alle Functions. Muss als ERSTES Modul in index.ts geladen werden:
// onCall/onSchedule übernehmen die Optionen beim Definieren. Wird ein Modul mit Functions vorher importiert,
// landen dessen Functions in us-central1 und ohne App-Check-Pflicht (v0.100 so beinahe passiert).
import { setGlobalOptions } from 'firebase-functions/v2'
setGlobalOptions({ region: 'europe-west3', maxInstances: 10, enforceAppCheck: process.env.FUNCTIONS_EMULATOR !== 'true' })
