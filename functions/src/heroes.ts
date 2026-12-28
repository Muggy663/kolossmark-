// Kommandanten: anwerben, ein- und auswechseln, Fähigkeiten neu verteilen, Ausrüstung anlegen, verstärken, schmieden.
// Plätze hängen am Kolossherz, der erste Kommandant ist kostenlos. Ausrüstungsbeute wird in den Belohnungswegen gewürfelt (gearDropWrite).
import { strictInt } from '../../src/shared/harden104r6'
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import {
  HEROES, HERO_KEYS, HERO_UNLOCK_HERZ, HERO_SWAP_COOLDOWN_MS, RESPEC_COOLDOWN_MS, PERK_LEVELS, PERKS, isHeroKey, heroLevel, heroSlots, recruitCost, respecCost, canPay,
  recruitedCount, activeCount, type Heroes,
} from '../../src/shared/heroes'
import {
  GEAR_MATS, INV_MAX, canAfford, emptyMats, enhanceCost, forgeCost, isGearSlot, bumpGearDay, dayCount, rollDrop, salvageValue, levelCap, COUNTS_TO_DAY, TIER_NAMES,
  type GearDrop, type GearItem, type GearMats, type GearSource, type GearState, type GearCost,
} from '../../src/shared/gear'
import { dayOf } from '../../src/shared/daily'
import { db, playerRef, requireAuth, stateFields, loadPlayer, checkSession, type PlayerDoc } from './common'

type HeroDoc = { heroes?: Heroes; gear?: GearState; heroSwapAt?: number }
const heroesOf = (doc: unknown) => ((doc as HeroDoc | undefined)?.heroes ?? {}) as Heroes

async function heroIsAway(tx: Transaction, uid: string, key: string): Promise<boolean> {
  const snap = await tx.get(db.collection('fleets').where('owner', '==', uid))
  return snap.docs.some((d) => (d.data() as { hero?: string }).hero === key)
}

export const recruitHero = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.hero
  if (!isHeroKey(key)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, Date.now(), req)
    const heroes = heroesOf(doc)
    if (heroes[key]?.bench) throw new HttpsError('failed-precondition', `${HEROES[key].name} wartet im Quartier. Setze sie über „Einsetzen“ wieder ein.`)
    if (heroes[key]) throw new HttpsError('failed-precondition', `${HEROES[key].name} fliegt schon für dich.`)
    const owned = activeCount(heroes)
    const slots = heroSlots(state.buildings.nervenzentrum)
    if (!slots) throw new HttpsError('failed-precondition', `Kommandanten gibt es ab Kolossherz ${HERO_UNLOCK_HERZ}.`)
    if (owned >= slots) throw new HttpsError('failed-precondition', 'Dein Kolossherz trägt gerade keine weiteren Kommandanten. Wechsle einen aus oder baue es weiter aus.')
    const c = recruitCost(recruitedCount(heroes))
    if (!canPay(state.res, state.goods.splitter, c)) throw new HttpsError('failed-precondition', 'Dafür fehlen Rohstoffe oder Sternensplitter.')
    if (c) { for (const k of RESOURCE_KEYS) state.res[k] -= c.res[k]; state.goods.splitter -= c.splitter }
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, [`heroes.${key}`]: { xp: 0 } })
  })
  return { ok: true, state: written }
})

/** Kommandant ins Quartier schicken oder wieder einsetzen. Erfahrung, Fähigkeiten und Ausrüstung bleiben erhalten. */
export const setHeroActive = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.hero
  const active = req.data?.active === true
  if (!isHeroKey(key)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  let swapAt = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const heroes = heroesOf(doc)
    const h = heroes[key]
    if (!h) throw new HttpsError('failed-precondition', 'Diesen Kommandanten hast du noch nicht angeworben.')
    const left = ((doc as HeroDoc).heroSwapAt ?? 0) + HERO_SWAP_COOLDOWN_MS - now
    if (left > 0) throw new HttpsError('failed-precondition', `Der nächste Wechsel ist in ${Math.ceil(left / 60000)} Min. möglich.`)
    if (active) {
      if (!h.bench) throw new HttpsError('failed-precondition', 'Dieser Kommandant ist schon eingesetzt.')
      if (activeCount(heroes) >= heroSlots(state.buildings.nervenzentrum)) throw new HttpsError('failed-precondition', 'Alle Plätze sind belegt. Wechsle zuerst einen anderen Kommandanten aus.')
    } else {
      if (h.bench) throw new HttpsError('failed-precondition', 'Dieser Kommandant ist schon im Quartier.')
      if (await heroIsAway(tx, uid, key)) throw new HttpsError('failed-precondition', `${HEROES[key].name} ist noch mit einer Flotte unterwegs. Nach der Heimkehr geht es.`)
    }
    swapAt = now
    tx.update(playerRef(uid), { [`heroes.${key}.bench`]: active ? FieldValue.delete() : true, heroSwapAt: now })
  })
  return { ok: true, at: swapAt }
})

/** Fähigkeiten eines Kommandanten zurücksetzen (kleine Gebühr in Rohstoffen und Splittern, Pause je Kommandant). */
export const respecPerks = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.hero
  if (!isHeroKey(key)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const h = heroesOf(doc)[key]
    if (!h) throw new HttpsError('failed-precondition', 'Diesen Kommandanten hast du noch nicht angeworben.')
    if (!h.perks?.some((p) => p === 0 || p === 1)) throw new HttpsError('failed-precondition', 'Es gibt noch nichts zurückzusetzen.')
    const left = (h.respecAt ?? 0) + RESPEC_COOLDOWN_MS - now
    if (left > 0) throw new HttpsError('failed-precondition', `Neu verteilen geht erst in ${Math.ceil(left / 3600000)} Std. wieder.`)
    const c = respecCost(heroLevel(h.xp))
    if (!canPay(state.res, state.goods.splitter, c)) throw new HttpsError('failed-precondition', 'Dafür fehlen Rohstoffe oder Sternensplitter.')
    for (const k of RESOURCE_KEYS) state.res[k] -= c.res[k]
    state.goods.splitter -= c.splitter
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, [`heroes.${key}.perks`]: FieldValue.delete(), [`heroes.${key}.respecAt`]: now })
  })
  return { ok: true, state: written }
})

/** Fähigkeit wählen: auf Stufe 3, 6 und 9 je eine von zwei. Zurücksetzen geht über respecPerks. */
export const choosePerk = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.hero
  const tier = strictInt(req.data?.tier, 0, 2) ?? -1, pick = strictInt(req.data?.pick, 0, 1) ?? -1
  if (!isHeroKey(key)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  if (![0, 1, 2].includes(tier) || ![0, 1].includes(pick)) throw new HttpsError('invalid-argument', 'Ungültige Auswahl.')
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(playerRef(uid))
    if (snap.data()) checkSession(snap.data() as unknown as PlayerDoc, req)
    const h = ((snap.data() as { heroes?: Heroes } | undefined)?.heroes ?? {})[key]
    if (!h) throw new HttpsError('failed-precondition', 'Diesen Kommandanten hast du noch nicht angeworben.')
    if (heroLevel(h.xp) < PERK_LEVELS[tier]) throw new HttpsError('failed-precondition', `Diese Fähigkeit gibt es ab Stufe ${PERK_LEVELS[tier]}.`)
    const perks = [...(h.perks ?? [])]
    if (perks[tier] === 0 || perks[tier] === 1) throw new HttpsError('failed-precondition', 'Hier hast du schon gewählt. Über „Neu verteilen“ kannst du sie zurücksetzen.')
    while (perks.length < tier) perks.push(-1)
    perks[tier] = pick
    tx.update(playerRef(uid), { [`heroes.${key}.perks`]: perks })
  })
  return { ok: true, perk: PERKS[key][tier][pick].name }
})

// ---- Ausrüstung -----------------------------------------------------------------------------------------------
const newMats = (g: GearState | undefined): GearMats => ({ ...emptyMats(), ...(g?.mats ?? {}) })

/**
 * Beute für eine Quelle würfeln und in derselben Transaktion gutschreiben (Material je Feld erhöhen, Stücke ins Lager).
 * doc ist das schon gelesene Spielerdokument (für Lagerplatz und Tagesabschlag). Ein volles Lager wird zu Schrott zerlegt.
 */
/** Beute für die Antwort an den Client (leer = null, damit alte Clients nichts Neues sehen). */
export type GearOut = { mats: Partial<GearMats>; pieces: { slot: string; tier: number }[] } | null
export const gearOutOf = (d: GearDrop): GearOut => (d.pieces.length || Object.keys(d.mats).length ? { mats: d.mats, pieces: d.pieces } : null)
export function gearDropWrite(tx: Transaction, uid: string, doc: unknown, source: GearSource, opt: { now: number; power?: number; count?: number }): GearDrop {
  const g = (doc as HeroDoc | undefined)?.gear
  const day = dayOf(opt.now), n = dayCount(g, day)
  const drop = rollDrop(source, opt.power ?? 0, Math.random, n, opt.count ?? 1)
  const room = Math.max(0, INV_MAX - (g?.inv?.length ?? 0))
  const keep = drop.pieces.slice(0, room)
  for (const p of drop.pieces.slice(room)) { const s = salvageValue({ tier: p.tier, lv: 0 }); for (const k of GEAR_MATS) if (s[k]) drop.mats[k] = (drop.mats[k] ?? 0) + s[k] }
  const seq = g?.seq ?? 0
  const items: GearItem[] = keep.map((p, i) => ({ id: `g${seq + i + 1}`, slot: p.slot, tier: p.tier, lv: 0 }))
  const mats: Record<string, unknown> = {}
  for (const k of GEAR_MATS) if (drop.mats[k]) mats[k] = FieldValue.increment(drop.mats[k]!)
  // Nichts gefallen und kein Tageszähler: keine Schreibung (spart Firestore-Kosten)
  if (!items.length && !Object.keys(mats).length && !COUNTS_TO_DAY[source]) { drop.pieces = keep; return drop }
  tx.set(playerRef(uid), {
    gear: {
      mats,
      ...(items.length ? { inv: FieldValue.arrayUnion(...items), seq: seq + items.length } : {}),
      day: COUNTS_TO_DAY[source] ? bumpGearDay(g, day) : (g?.day ?? { d: day, n: 0 }),
    },
  }, { merge: true })
  drop.pieces = keep
  return drop
}

function findItem(h: Heroes, g: GearState, data: { hero?: unknown; slot?: unknown; itemId?: unknown }): { item: GearItem; where: 'worn' | 'inv'; hero?: keyof Heroes; idx: number } {
  if (typeof data.itemId === 'string') {
    const idx = (g.inv ?? []).findIndex((i) => i.id === data.itemId)
    if (idx < 0) throw new HttpsError('not-found', 'Dieses Stück liegt nicht mehr im Lager.')
    return { item: g.inv![idx], where: 'inv', idx }
  }
  if (!isHeroKey(data.hero) || !isGearSlot(data.slot)) throw new HttpsError('invalid-argument', 'Ungültiges Ausrüstungsstück.')
  const it = h[data.hero]?.gear?.[data.slot]
  if (!it) throw new HttpsError('not-found', 'Auf diesem Platz liegt nichts.')
  return { item: it, where: 'worn', hero: data.hero, idx: -1 }
}
const spend = (mats: GearMats, c: GearCost) => { for (const k of GEAR_MATS) mats[k] -= c[k] }

/** Anlegen: ein Stück aus dem Lager auf einen Platz des Kommandanten. Das alte Stück wandert zurück ins Lager. itemId leer + slot = ablegen. */
export const equipGear = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.hero
  if (!isHeroKey(key)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(playerRef(uid))
    const doc = snap.data() as HeroDoc | undefined
    if (doc) checkSession(doc as unknown as PlayerDoc, req)   // gesperrtes Zweitgerät darf nichts verändern
    const h = heroesOf(doc)
    if (!h[key]) throw new HttpsError('failed-precondition', 'Diesen Kommandanten hast du noch nicht angeworben.')
    const g = doc?.gear ?? {}
    const inv = [...(g.inv ?? [])]
    if (typeof req.data?.itemId === 'string') {
      const idx = inv.findIndex((i) => i.id === req.data.itemId)
      if (idx < 0) throw new HttpsError('not-found', 'Dieses Stück liegt nicht mehr im Lager.')
      const [it] = inv.splice(idx, 1)
      const old = h[key]!.gear?.[it.slot]
      if (old) inv.push(old)
      tx.update(playerRef(uid), { [`heroes.${key}.gear.${it.slot}`]: it, 'gear.inv': inv })
    } else {
      const slot = req.data?.slot
      if (!isGearSlot(slot)) throw new HttpsError('invalid-argument', 'Ungültiger Platz.')
      const old = h[key]!.gear?.[slot]
      if (!old) throw new HttpsError('failed-precondition', 'Auf diesem Platz liegt nichts.')
      if (inv.length >= INV_MAX) throw new HttpsError('failed-precondition', 'Dein Lager ist voll. Zerlege zuerst ein paar Stücke.')
      inv.push(old)
      tx.update(playerRef(uid), { [`heroes.${key}.gear.${slot}`]: FieldValue.delete(), 'gear.inv': inv })
    }
  })
  return { ok: true }
})

/** Verstärken: bis zu 'steps' Stufen (Standard 1), solange das Material reicht. Ziel: itemId (Lager) oder hero + slot (angelegt). */
export const enhanceGear = onCall(async (req) => {
  const uid = requireAuth(req)
  const steps = Math.max(1, Math.min(20, Math.floor(Number(req.data?.steps ?? 1)) || 1))
  let out = { lv: 0, tier: 0, done: 0 }
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as HeroDoc | undefined
    if (doc) checkSession(doc as unknown as PlayerDoc, req)
    const g = doc?.gear ?? {}
    const f = findItem(heroesOf(doc), g, req.data ?? {})
    const mats = newMats(g), it = { ...f.item }
    let done = 0
    for (let i = 0; i < steps; i++) {
      const c = enhanceCost(it)
      if (!c) { if (!done) throw new HttpsError('failed-precondition', it.tier >= 5 ? 'Höchste Stufe erreicht.' : `Auf Höchststufe (${levelCap(it.tier)}). Jetzt kannst du schmieden.`); break }
      if (!canAfford(mats, c)) { if (!done) throw new HttpsError('failed-precondition', 'Dafür fehlt Material.'); break }
      spend(mats, c); it.lv++; done++
    }
    const upd: Record<string, FieldValue | Partial<unknown> | undefined> = { 'gear.mats': mats }
    if (f.where === 'inv') { const inv = [...(g.inv ?? [])]; inv[f.idx] = it; upd['gear.inv'] = inv } else upd[`heroes.${f.hero}.gear.${it.slot}`] = it
    tx.update(playerRef(uid), upd)
    out = { lv: it.lv, tier: it.tier, done }
  })
  return { ok: true, ...out }
})

/** Schmieden: ein Stück auf Höchststufe steigt eine Seltenheit auf (behält seine Stufe). */
export const forgeGear = onCall(async (req) => {
  const uid = requireAuth(req)
  let out = { tier: 0, name: '' }
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as HeroDoc | undefined
    if (doc) checkSession(doc as unknown as PlayerDoc, req)
    const g = doc?.gear ?? {}
    const f = findItem(heroesOf(doc), g, req.data ?? {})
    const c = forgeCost(f.item)
    if (!c) throw new HttpsError('failed-precondition', f.item.tier >= 5 ? 'Das Stück ist schon Rot.' : 'Zum Schmieden muss das Stück zuerst auf Höchststufe sein.')
    const mats = newMats(g)
    if (!canAfford(mats, c)) throw new HttpsError('failed-precondition', 'Dafür fehlt Material.')
    spend(mats, c)
    const it = { ...f.item, tier: f.item.tier + 1 }
    const upd: Record<string, FieldValue | Partial<unknown> | undefined> = { 'gear.mats': mats }
    if (f.where === 'inv') { const inv = [...(g.inv ?? [])]; inv[f.idx] = it; upd['gear.inv'] = inv } else upd[`heroes.${f.hero}.gear.${it.slot}`] = it
    tx.update(playerRef(uid), upd)
    out = { tier: it.tier, name: TIER_NAMES[it.tier] }
  })
  return { ok: true, ...out }
})

/** Zerlegen: Stück aus dem Lager in Material umwandeln. */
export const salvageGear = onCall(async (req) => {
  const uid = requireAuth(req)
  const ids: string[] = Array.isArray(req.data?.itemIds) ? req.data.itemIds.filter((x: unknown) => typeof x === 'string').slice(0, INV_MAX) : typeof req.data?.itemId === 'string' ? [req.data.itemId] : []
  if (!ids.length) throw new HttpsError('invalid-argument', 'Nichts ausgewählt.')
  let got: GearMats = emptyMats()
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as HeroDoc | undefined
    if (doc) checkSession(doc as unknown as PlayerDoc, req)
    const g = doc?.gear ?? {}
    const mats = newMats(g)
    got = emptyMats()
    const inv = (g.inv ?? []).filter((it) => {
      if (!ids.includes(it.id)) return true
      const s = salvageValue(it)
      for (const k of GEAR_MATS) { mats[k] += s[k]; got[k] += s[k] }
      return false
    })
    if (inv.length === (g.inv ?? []).length) throw new HttpsError('not-found', 'Diese Stücke liegen nicht mehr im Lager.')
    tx.update(playerRef(uid), { 'gear.mats': mats, 'gear.inv': inv })
  })
  return { ok: true, got }
})
