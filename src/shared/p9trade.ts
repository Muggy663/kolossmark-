// Handelsaufträge zwischen Spielern (v0.105, Paket p9). Reine Regeln, testbar ohne Firebase.
// Ein Auftrag: Die Ausstellerin gibt X (kommt sofort in Treuhand) und will Y. Wer annimmt, zahlt Y und bekommt X.
// Auf beiden Seiten verbrennen 5 % (Händlerin: 4 %). Kurs höchstens Faktor 3 vom üblichen Nomaden-Wert, Konten unter 3 Tagen gesperrt,
// Tageslimit, Ablauf nach 48 h (Rückgabe beim nächsten Abruf), keine Extremkurse innerhalb derselben Herde.
import { TRADE_KEYS, type TradeKey } from './frontier'
import { marketValue } from './market'

export const ORDER_FEE = 0.05
export const ORDER_TTL_MS = 48 * 3_600_000
/** Kurs: Wert des Gewünschten geteilt durch Wert des Angebotenen, erlaubt 1/3 bis 3. */
export const ORDER_MAX_FACTOR = 3
/** Innerhalb einer Herde gilt eine engere Grenze (verhindert Wertverschiebung zwischen Zweitkonten). */
export const ORDER_HERD_MAX_FACTOR = 1.5
export const ORDER_MIN_AGE_MS = 3 * 86_400_000
export const ORDER_MAX_OPEN = 5
export const ORDER_MAX_AMOUNT = 2_000_000
/** Tageslimit je Konto: Anzahl (ausstellen + annehmen) und Wert in Erz. */
export const ORDER_DAILY_COUNT = 12
export const ORDER_DAILY_VALUE = 300_000
export const ORDER_PAGE_MAX = 30

export interface OrderSide { key: TradeKey; amount: number }
export interface TradeOrder { maker: string; makerName: string; makerHerd: string | null; give: OrderSide; want: OrderSide; createdAt: number; expiresAt: number }
export interface OrderDaily { day: string; n: number; v: number }

export const isOrderKey = (k: unknown): k is TradeKey => typeof k === 'string' && (TRADE_KEYS as string[]).includes(k)
export const sideValue = (s: OrderSide) => marketValue(s.key) * s.amount
/** Kurs des Auftrags (1 = üblicher Wert). */
export const orderRate = (give: OrderSide, want: OrderSide) => sideValue(want) / Math.max(1e-9, sideValue(give))
export const rateOk = (rate: number, maxFactor = ORDER_MAX_FACTOR) => rate >= 1 / maxFactor && rate <= maxFactor
export const orderFeeOf = (amount: number, fee = ORDER_FEE) => Math.min(amount, Math.ceil(amount * fee))
/** Was nach der Gebühr ankommt. */
export const afterFee = (amount: number, fee = ORDER_FEE) => amount - orderFeeOf(amount, fee)
export const orderExpired = (o: Pick<TradeOrder, 'expiresAt'>, now: number) => o.expiresAt <= now
export const orderAgeOk = (joinedAt: number | undefined, now: number) => typeof joinedAt !== 'number' || now - joinedAt >= ORDER_MIN_AGE_MS

export type OrderError = 'key' | 'amount' | 'same' | 'rate' | 'young' | 'open' | 'daily' | 'own' | 'expired' | 'herd' | 'funds' | 'gone'
export const ORDER_ERRORS: Record<OrderError, string> = {
  key: 'Diese Ware ist nicht handelbar.', amount: 'Ungültige Menge.', same: 'Tausche zwei verschiedene Waren.',
  rate: 'Der Kurs ist zu extrem. Erlaubt ist höchstens das Dreifache des üblichen Werts, in beide Richtungen.',
  young: 'Neue Konten (unter 3 Tagen) können noch nicht mit Spielern handeln.', open: `Höchstens ${ORDER_MAX_OPEN} offene Aufträge.`,
  daily: 'Das Tageslimit für Handelsaufträge ist erreicht. Morgen geht es weiter.', own: 'Eigene Aufträge kannst du nicht annehmen.',
  expired: 'Der Auftrag ist abgelaufen.', herd: 'Innerhalb einer Herde sind nur faire Kurse erlaubt (höchstens das 1,5-Fache).',
  funds: 'Davon hast du nicht genug.', gone: 'Den Auftrag gibt es nicht mehr.',
}

/** Eingabe eines neuen Auftrags prüfen (ohne Kontostand). */
export function checkNewOrder(give: OrderSide, want: OrderSide, joinedAt: number | undefined, now: number): OrderError | null {
  if (!isOrderKey(give.key) || !isOrderKey(want.key)) return 'key'
  for (const s of [give, want]) if (!Number.isInteger(s.amount) || s.amount < 1 || s.amount > ORDER_MAX_AMOUNT) return 'amount'
  if (give.key === want.key) return 'same'
  if (!orderAgeOk(joinedAt, now)) return 'young'
  if (!rateOk(orderRate(give, want))) return 'rate'
  return null
}
/** Tageszähler fortschreiben. Gibt null zurück, wenn das Limit überschritten würde. */
export function bumpOrderDaily(d: OrderDaily | undefined, day: string, value: number): OrderDaily | null {
  const cur = d && d.day === day ? d : { day, n: 0, v: 0 }
  const next = { day, n: cur.n + 1, v: cur.v + Math.round(value) }
  return next.n > ORDER_DAILY_COUNT || next.v > ORDER_DAILY_VALUE ? null : next
}
/** Darf `taker` den Auftrag annehmen? `sameHerd` = beide gehören zur selben Herde. */
export function checkTake(o: TradeOrder, taker: { uid: string; joinedAt?: number; herd?: string | null }, now: number): OrderError | null {
  if (o.maker === taker.uid) return 'own'
  if (orderExpired(o, now)) return 'expired'
  if (!orderAgeOk(taker.joinedAt, now)) return 'young'
  const sameHerd = !!taker.herd && taker.herd === o.makerHerd
  if (sameHerd && !rateOk(orderRate(o.give, o.want), ORDER_HERD_MAX_FACTOR)) return 'herd'
  return null
}
/** Zuschnitt für die Liste (ohne Treuhand-Interna). */
export function orderView(id: string, o: TradeOrder, uid: string, now: number) {
  return { id, maker: o.maker === uid ? 'ich' : o.makerName, mine: o.maker === uid, give: o.give, want: o.want, expiresAt: o.expiresAt, expired: orderExpired(o, now), rate: Math.round(orderRate(o.give, o.want) * 100) / 100 }
}
export type P9OrderRow = ReturnType<typeof orderView>
/** Blättern: Seitengröße begrenzen. */
export const pageLimit = (raw: unknown) => { const n = typeof raw === 'number' && Number.isInteger(raw) ? raw : 20; return Math.min(ORDER_PAGE_MAX, Math.max(1, n)) }
