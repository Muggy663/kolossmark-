// Spielzeit = Serverzeit. Falsch gestellte Geräteuhren verschieben sonst die Kolosse.
let offset = 0
let bestRtt = Infinity

/** Übernimmt die Serverzeit aus einer Antwort; die Messung mit der kürzesten Laufzeit gewinnt. */
export function setServerTime(serverNow: number, sentAt: number, receivedAt: number) {
  const rtt = receivedAt - sentAt
  // Unsinnige Werte (Uhr zurueckgestellt, NaN) ignorieren
  if (!Number.isFinite(serverNow) || !Number.isFinite(rtt) || rtt < 0 || rtt > 60_000) return
  if (rtt > bestRtt * 1.5 && bestRtt < Infinity) { bestRtt *= 1.02; return }   // beste Laufzeit altert langsam: spaetere Messungen duerfen sie ablösen
  bestRtt = Math.min(bestRtt, rtt)
  offset = serverNow + rtt / 2 - receivedAt
}

/** Aktuelle Spielzeit in Millisekunden (Serveruhr). */
export function gameNow(): number {
  return Date.now() + offset
}

export function clockOffset(): number {
  return offset
}
