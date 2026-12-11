// Spielzeit = Serverzeit. Falsch gestellte Geräteuhren verschieben sonst die Kolosse.
let offset = 0
let bestRtt = Infinity

/** Übernimmt die Serverzeit aus einer Antwort; die Messung mit der kürzesten Laufzeit gewinnt. */
export function setServerTime(serverNow: number, sentAt: number, receivedAt: number) {
  const rtt = receivedAt - sentAt
  if (rtt > bestRtt * 1.5 && bestRtt < Infinity) return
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
