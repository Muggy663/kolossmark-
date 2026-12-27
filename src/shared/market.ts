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
/** Neue Konten (unter 3 Tagen) handeln nur zu fairen Preisen. So lässt sich kein Wert über Zweitkonten verschieben (Verschenken per Wucherpreis). */
export const MARKET_NEWBIE_MS = 3 * 86_400_000
export const MARKET_NEWBIE_MIN = 0.6
export const MARKET_NEWBIE_MAX = 1.6
/** Wer verschenkt hier Wert? Bei zu niedrigem Preis der Verkäufer, bei zu hohem der Käufer. Gesperrt, wenn dieses Konto neu ist. */
export function newbieTransfer(ratio: number, sellerAgeMs: number, buyerAgeMs: number): 'seller' | 'buyer' | null {
  if (ratio < MARKET_NEWBIE_MIN && sellerAgeMs < MARKET_NEWBIE_MS) return 'seller'
  if (ratio > MARKET_NEWBIE_MAX && buyerAgeMs < MARKET_NEWBIE_MS) return 'buyer'
  return null
}
export const NEWBIE_MARKET_TEXT = 'Neue Konten (unter 3 Tagen) handeln nur zu Preisen zwischen 60 % und 160 % des üblichen Werts.'
export const offerValid = (give: MarketSide, want: MarketSide) => {
  const r = offerRatio(give, want)
  return give.key !== want.key && r >= MARKET_RATIO_MIN && r <= MARKET_RATIO_MAX
}
/** Mindestbetrag für das nächste Gebot. */
export const nextMinBid = (o: Pick<MarketOffer, 'auction'>) =>
  o.auction?.bid ? Math.ceil(o.auction.bid.amount * (1 + BID_STEP)) + 1 : (o.auction?.minBid ?? 1)

/** Preisvorschlag für den Spielermarkt: Menge von `want` je 1 `give`.
 * Grundlage sind offene Festpreis-Angebote desselben Paars (Median, auch in Gegenrichtung), sonst der Grundwert.
 * Das Ergebnis liegt immer im erlaubten Bereich (MARKET_RATIO_MIN..MAX um den Grundwert). */
export function marketUnitPrice(give: string, want: string, offers: Pick<MarketOffer, 'give' | 'want' | 'auction'>[]): { price: number; basis: 'angebote' | 'grundwert'; n: number } {
  const base = marketValue(give) / marketValue(want)
  const samples: number[] = []
  for (const o of offers) {
    if (o.auction || o.give.amount <= 0 || o.want.amount <= 0) continue
    if (o.give.key === give && o.want.key === want) samples.push(o.want.amount / o.give.amount)
    else if (o.give.key === want && o.want.key === give) samples.push(o.give.amount / o.want.amount)
  }
  samples.sort((a, b) => a - b)
  const clamp = (p: number) => Math.min(base * MARKET_RATIO_MAX * 0.98, Math.max(base * MARKET_RATIO_MIN * 1.02, p))
  if (!samples.length) return { price: base, basis: 'grundwert', n: 0 }
  const mid = samples.length >> 1
  const med = samples.length % 2 ? samples[mid] : (samples[mid - 1] + samples[mid]) / 2
  return { price: clamp(med), basis: 'angebote', n: samples.length }
}
/** Fairer Gegenwert (Menge von `want`) für `giveAmount` von `give`. */
export const suggestWantAmount = (give: string, giveAmount: number, want: string, offers: Parameters<typeof marketUnitPrice>[2]) =>
  Math.max(1, Math.round(giveAmount * marketUnitPrice(give, want, offers).price))
/** „Ich brauche X“: Wie viel `give` muss ich bieten, damit `wantAmount` von `want` ein fairer Preis ist? */
export const suggestGiveAmount = (give: string, want: string, wantAmount: number, offers: Parameters<typeof marketUnitPrice>[2]) =>
  Math.max(1, Math.ceil(wantAmount / marketUnitPrice(give, want, offers).price))
