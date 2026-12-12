// Spielermarkt: Festpreis-Angebote und Auktionen mit Sofortkauf. Die Ware liegt treuhänderisch bei den Nomaden.
import { TRADE_KEYS, GOODS, type TradeKey } from './frontier'
import { parseFrag, fragName } from './relics'

export const MARKET_FEE = 0.05
export const MARKET_MAX_OPEN = 5
export const MARKET_HOURS = 48
export const AUCTION_HOURS = [6, 12, 24, 48]
export const MARKET_MAX_AMOUNT = 5_000_000
/** Mindestschritt beim Überbieten. */
export const BID_STEP = 0.05
/** Grundwerte zur Plausibilitätsprüfung (in Erz). */
export const MARKET_VALUE: Record<TradeKey, number> = { erz: 1, kristall: 1.6, plasma: 3, splitter: 450, perlen: 1100, urkern: 4000 }
export const MARKET_RATIO_MIN = 0.4
export const MARKET_RATIO_MAX = 2.5

/** Handelbar: Rohstoffe, Sondergüter und Relikt-Fragmente („frag:relikt:n“). */
export type MarketKey = TradeKey | `frag:${string}`
export const isMarketKey = (k: string): k is MarketKey => (TRADE_KEYS as string[]).includes(k) || !!parseFrag(k)
export const isTradeKey = isMarketKey
export function marketValue(k: string): number {
  const f = parseFrag(k)
  if (f) return f.n === 6 ? 5000 : 2500
  return MARKET_VALUE[k as TradeKey] ?? 1
}
export function marketLabel(k: string): string {
  if (parseFrag(k)) return fragName(k)
  if (k === 'erz') return '⛏ Erz'
  if (k === 'kristall') return '💎 Kristall'
  if (k === 'plasma') return '🧪 Plasma'
  const g = (GOODS as Record<string, { icon: string; name: string }>)[k]
  return g ? `${g.icon} ${g.name}` : k
}

export interface MarketSide { key: MarketKey; amount: number }
export interface MarketOffer {
  id: string
  seller: string
  sellerName: string
  give: MarketSide
  /** Festpreis bzw. Sofortkaufpreis. */
  want: MarketSide
  createdAt: number
  expiresAt: number
  /** Auktion: Mindestgebot und aktuelles Höchstgebot (in der Währung von `want`). */
  auction?: { minBid: number; bid?: { uid: string; name: string; amount: number } | null } | null
}
/** Verhältnis Gegenwert / Angebotswert (1 = fair nach Grundwert). */
export function offerRatio(give: MarketSide, want: MarketSide) {
  return (marketValue(want.key) * want.amount) / Math.max(1e-9, marketValue(give.key) * give.amount)
}
export const offerValid = (give: MarketSide, want: MarketSide) => {
  const r = offerRatio(give, want)
  return give.key !== want.key && r >= MARKET_RATIO_MIN && r <= MARKET_RATIO_MAX
}
/** Mindestbetrag für das nächste Gebot. */
export const nextMinBid = (o: Pick<MarketOffer, 'auction'>) =>
  o.auction?.bid ? Math.ceil(o.auction.bid.amount * (1 + BID_STEP)) + 1 : (o.auction?.minBid ?? 1)
