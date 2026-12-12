// Spielermarkt: Angebote zwischen Kommandanten. Die Ware liegt treuhänderisch bei den Nomaden, bis jemand annimmt.
import { TRADE_KEYS, type TradeKey } from './frontier'

export const MARKET_FEE = 0.05
export const MARKET_MAX_OPEN = 5
export const MARKET_HOURS = 48
export const MARKET_MAX_AMOUNT = 5_000_000
/** Grundwerte zur Plausibilitätsprüfung (in Erz). */
export const MARKET_VALUE: Record<TradeKey, number> = { erz: 1, kristall: 1.6, plasma: 3, splitter: 450, perlen: 1100, urkern: 4000 }
/** Erlaubtes Verhältnis Gegenwert/Angebot – verhindert Verschenken zwischen Konten. */
export const MARKET_RATIO_MIN = 0.4
export const MARKET_RATIO_MAX = 2.5

export interface MarketOffer {
  id: string
  seller: string
  sellerName: string
  give: { key: TradeKey; amount: number }
  want: { key: TradeKey; amount: number }
  createdAt: number
  expiresAt: number
}
export const isTradeKey = (k: string): k is TradeKey => (TRADE_KEYS as string[]).includes(k)
/** Verhältnis Gegenwert / Angebotswert (1 = fair nach Grundwert). */
export function offerRatio(give: { key: TradeKey; amount: number }, want: { key: TradeKey; amount: number }) {
  return (MARKET_VALUE[want.key] * want.amount) / Math.max(1e-9, MARKET_VALUE[give.key] * give.amount)
}
export const offerValid = (give: { key: TradeKey; amount: number }, want: { key: TradeKey; amount: number }) => {
  const r = offerRatio(give, want)
  return give.key !== want.key && r >= MARKET_RATIO_MIN && r <= MARKET_RATIO_MAX
}
