// Zeigt neue Ausrüstungsbeute an, wenn der Server sie nur in den Spielerdaten ablegt (Turm, Minispiel, Tagesaufgaben).
// Vorher-Stand merken, nach dem Kampf/Abholen kurz auf den neuen Spielstand warten und den Unterschied melden.
import { gearState } from './heroStore'
import { GEAR_MATS, INV_MAX, MAT_LABEL, SLOT_DEF, TIER_NAMES, type GearMat } from './shared/gear'
import { toast } from './toast'
import { t } from './i18n'

export interface LootSnap { ids: Set<string>; mats: Record<GearMat, number> }

export function lootSnap(): LootSnap {
  const g = gearState.value
  const mats = { schrott: 0, kern: 0, essenz: 0, prisma: 0 } as Record<GearMat, number>
  for (const k of GEAR_MATS) mats[k] = g.mats?.[k] ?? 0
  return { ids: new Set((g.inv ?? []).map((i) => i.id)), mats }
}

/** Beutezeilen seit dem Vorher-Stand (nur Zuwächse). */
export function lootLines(snap: LootSnap): string[] {
  const g = gearState.value
  const out: string[] = []
  for (const k of GEAR_MATS) {
    const d = (g.mats?.[k] ?? 0) - snap.mats[k]
    if (d > 0) out.push(`${d} ${t(MAT_LABEL[k])}`)
  }
  for (const i of g.inv ?? []) if (!snap.ids.has(i.id)) out.push(`${t(SLOT_DEF[i.slot].name)} (${t(TIER_NAMES[i.tier])})`)
  return out
}

/** Wartet bis zu ~5 s auf den neuen Spielstand und zeigt einmalig die Beute als Hinweis. */
export function announceLoot(snap: LootSnap, from: string, cb?: (lines: string[]) => void) {
  let n = 0
  const tick = () => {
    const lines = lootLines(snap)
    if (lines.length) { if (cb) cb(lines); else toast(t('Neue Beute im Lager'), `${t(from)}: ${lines.join(', ')}`, 'success', 5000); return }
    if (++n < 5) setTimeout(tick, 900)
  }
  setTimeout(tick, 700)
}

// ---- Exakte Beute aus der Serverantwort (towerFight, claimMinigame, diveAct liefern `gear`) ----
/** Form der Serverantwort: Material und Stücke der gerade gefallenen Beute (oder null). */
export type GearOutLike = { mats?: Partial<Record<GearMat, number>>; pieces?: { slot: string; tier: number }[] } | null | undefined
/** Beutezeilen aus der Serverantwort, z. B. "2 Wrackschrott", "Kompass (Blau)". Leer, wenn nichts fiel. */
export function gearOutLines(gear: GearOutLike): string[] {
  const out: string[] = []
  if (!gear) return out
  for (const k of GEAR_MATS) { const n = gear.mats?.[k] ?? 0; if (n > 0) out.push(`${n} ${t(MAT_LABEL[k])}`) }
  for (const p of gear.pieces ?? []) {
    const def = (SLOT_DEF as Record<string, { name: string } | undefined>)[p.slot]
    const tier = Math.max(0, Math.min(TIER_NAMES.length - 1, p.tier | 0))
    out.push(`${def ? t(def.name) : p.slot} (${t(TIER_NAMES[tier])})`)
  }
  return out
}
/** Ist das Lager voll? Dann verfallen neue Ausrüstungsstücke. */
export const gearInvFull = () => (gearState.value.inv?.length ?? 0) >= INV_MAX
/**
 * Hilfsfunktion für alle Beutequellen (auch den Tauchgang): zeigt die exakte Beute aus `r.gear` als Hinweis
 * und warnt, wenn das Lager voll ist. Ohne `gear` in der Antwort passiert nichts (Rückgabe: leere Liste).
 * Aufruf: `showGearLoot(r.data.gear, 'Tauchgang')` oder mit `cb`, um die Zeilen selbst anzuzeigen.
 */
export function showGearLoot(gear: GearOutLike, from: string, cb?: (lines: string[]) => void): string[] {
  const lines = gearOutLines(gear)
  if (!lines.length) return lines
  if (cb) cb(lines)
  else toast(t('Neue Beute im Lager'), `${t(from)}: ${lines.join(', ')}`, 'success', 5000)
  if ((gear?.pieces?.length ?? 0) && gearInvFull()) toast(t('Lager voll'), t('Neue Ausrüstung verfällt, solange das Lager voll ist. Zerlege alte Stücke.'), 'warn', 6000)
  return lines
}