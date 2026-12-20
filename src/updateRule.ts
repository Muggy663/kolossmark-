/** Lädt neu, wenn der Server eine andere Build-Nummer meldet, wir dafür noch nicht neu geladen haben und gerade nichts Wichtiges läuft. */
export function shouldReload(local: string, remote: string | null | undefined, alreadyTriedFor: string | null, busy: boolean): boolean {
  if (!remote || remote === local) return false
  if (alreadyTriedFor === remote) return false   // schon einmal neu geladen und die Nummer stimmt noch nicht: kein Neuladen in Schleife
  return !busy
}
