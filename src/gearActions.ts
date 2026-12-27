// Aktionen für die Kommandanten-Ausrüstung (Verstärken, Schmieden, Anlegen, Zerlegen) mit Rückmeldung.
import { api, failMsg } from './firebase'
import { toast } from './toast'
import { t } from './i18n'
import { GEAR_MATS, MAT_LABEL, TIER_NAMES, type GearCost, type GearMats } from './shared/gear'
import { gearState } from './heroStore'

export type GearTarget = { itemId: string } | { hero: string; slot: string }
export const gearImg = (slot: string, tier: number) => `/img/gear/${slot}-${tier}.webp`
export interface CostPart { k: keyof GearMats; label: string; n: number; ok: boolean }
/** Kosten als Liste mit Hinweis, ob das Material reicht. */
export function costParts(c: GearCost | null): CostPart[] {
  if (!c) return []
  return GEAR_MATS.filter((k) => c[k] > 0).map((k) => ({ k, label: t(MAT_LABEL[k]), n: c[k], ok: (gearState.value.mats?.[k] ?? 0) >= c[k] }))
}
export async function doEnhance(target: GearTarget, steps = 1): Promise<boolean> {
  try {
    const r = await api.enhanceGear({ ...target, steps })
    toast(t('⚙ Verstärkt'), t(`Jetzt Stufe ${r.data.lv}`), 'success', 1800)
    return true
  } catch (e) { failMsg(e); return false }
}
export async function doForge(target: GearTarget): Promise<boolean> {
  try {
    const r = await api.forgeGear({ ...target })
    toast(t('🔥 Geschmiedet'), `${t('Neue Seltenheit')}: ${t(TIER_NAMES[r.data.tier])}`, 'epic', 3500)
    return true
  } catch (e) { failMsg(e); return false }
}