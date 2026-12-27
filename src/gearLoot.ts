// Zeigt neue Ausrüstungsbeute an, wenn der Server sie nur in den Spielerdaten ablegt (Turm, Minispiel, Tagesaufgaben).
// Vorher-Stand merken, nach dem Kampf/Abholen kurz auf den neuen Spielstand warten und den Unterschied melden.
import { gearState } from './heroStore'
import { GEAR_MATS, MAT_LABEL, SLOT_DEF, TIER_NAMES, type GearMat } from './shared/gear'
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
