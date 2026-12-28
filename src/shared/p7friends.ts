// Freunde und Geschenke (v0.105, Paket p7): Regeln als reine Funktionen, gemeinsam für Client und Server.

export const FRIEND_MAX = 30
export const FRIEND_REQ_MAX = 20
/** Ein kleines Geschenk je Freund und Tag. Das Geschenk wird neu erzeugt (kein Abzug beim Sender), darum klein und gedeckelt. */
export const GIFT = { erz: 250, kristall: 150, plasma: 60 } as const
export const GIFT_RECV_DAILY = 5
/** Konten unter 3 Tagen dürfen nicht schicken (gegen Zweitkonten). */
export const GIFT_SEND_MIN_AGE_MS = 3 * 86_400_000
/** Ein Freund kann erst nach so langer Freundschaft als Echo mittauchen. */
export const DUO_FRIEND_MIN_MS = 24 * 3_600_000
export const FRIEND_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/
export const FRIEND_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export interface FriendEntry { name: string; since: number; /** Tag (usageDay) des letzten Geschenks an diesen Freund. */ sent?: string }
export interface FriendsDoc {
  code?: string
  friends?: Record<string, FriendEntry>
  inc?: Record<string, { name: string; at: number }>
  out?: Record<string, { name: string; at: number }>
  recv?: { day: string; n: number; from?: string[] }
}

/** Tageskennung wie `usageDay` des Servers (UTC+1). */
export const giftDay = (t: number) => new Date(t + 3_600_000).toISOString().slice(0, 10)

/** Eingabe „Name oder Code“: ein Code ist „KM-ABCD2345“ oder „ABCD2345“, alles andere wird als Spielername geprüft. */
export function parseFriendQuery(raw: unknown): { kind: 'code'; code: string } | { kind: 'name'; name: string } | null {
  if (typeof raw !== 'string' || raw.length > 60) return null
  const s = raw.trim()
  const c = s.toUpperCase().replace(/^KM-/, '').replace(/\s+/g, '')
  if (FRIEND_CODE_RE.test(c) && !/[a-z]/.test(s.replace(/^km-/i, ''))) return { kind: 'code', code: c }
  const n = s.toLowerCase()
  return /^[a-z0-9äöüß _-]{3,20}$/.test(n) ? { kind: 'name', name: n } : null
}
/** Code aus Zufallszahlen (jeweils 0 bis 1). */
export function makeFriendCode(rnd: () => number): string {
  let s = ''
  for (let i = 0; i < 8; i++) s += FRIEND_CODE_CHARS[Math.min(FRIEND_CODE_CHARS.length - 1, Math.floor(rnd() * FRIEND_CODE_CHARS.length))]
  return s
}
export const showCode = (c: string) => 'KM-' + c

/** Grobe Aktivität eines Freundes (keine genauen Zeiten). */
export type Activity = 'today' | 'week' | 'longer'
export function activityOf(lastSeen: number, now: number): Activity {
  const ago = now - lastSeen
  return ago < 36 * 3_600_000 ? 'today' : ago < 7 * 86_400_000 ? 'week' : 'longer'
}
export const ACTIVITY_TEXT: Record<Activity, string> = { today: 'heute aktiv', week: 'diese Woche aktiv', longer: 'länger nicht da' }

/** Wie viele Geschenke heute noch ankommen dürfen. */
export const giftsLeft = (recv: FriendsDoc['recv'], now: number) => Math.max(0, GIFT_RECV_DAILY - (recv?.day === giftDay(now) ? recv.n : 0))

/** Grund, warum ein Geschenk nicht geht (null = geht). `senderAge`/`friend`/`recv` stammen vom Server. */
export function giftBlock(o: { senderAge: number | undefined; friend: FriendEntry | undefined; recv: FriendsDoc['recv']; now: number }): string | null {
  if (typeof o.senderAge === 'number' && o.senderAge < GIFT_SEND_MIN_AGE_MS) return 'Dein Konto ist noch zu neu zum Verschenken (ab 3 Tagen).'
  if (!o.friend) return 'Das ist keiner deiner Freunde.'
  if (o.friend.sent === giftDay(o.now)) return 'Heute hast du dieser Person schon etwas geschickt.'
  if (giftsLeft(o.recv, o.now) <= 0) return 'Diese Person hat heute schon genug Geschenke bekommen.'
  return null
}

/** Fortschreibung der Empfangsanzahl nach einem Geschenk. */
export function recvAfter(recv: FriendsDoc['recv'], now: number, from: string): NonNullable<FriendsDoc['recv']> {
  const day = giftDay(now)
  const cur = recv?.day === day ? recv : { day, n: 0, from: [] as string[] }
  return { day, n: cur.n + 1, from: [...(cur.from ?? []), from].slice(-GIFT_RECV_DAILY) }
}

/** Darf der Freund als Echo mittauchen? Grund oder null. */
export function friendDuoBlock(f: FriendEntry | undefined, now: number): string | null {
  if (!f) return 'ist kein Freund'
  if (now - f.since < DUO_FRIEND_MIN_MS) return 'ist erst seit kurzem dein Freund'
  return null
}
