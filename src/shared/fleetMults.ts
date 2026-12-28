// Gemeinsame Rechnung der Flottenwerte (Tempo, Hülle, Angriff, Schild, Fracht) aus Genom, Relikten, Ausrüstung und Gebäuden.
// launchFleet (Einzelflotte) und der Sammelangriff (Rally) nutzen dieselbe Formel, damit sie nie auseinanderlaufen.
// Kommandant und Nachbrenner kommen in launchFleet als Faktoren dazu.
import { warpSpeed, tractorCargo, type PlayerState } from './economy'
import { fleetSpeedMult, hullMult, attackMult, shieldMult, cargoMult } from './genome'
import { relicSpeed, relicHull } from './relics'
import { equipSpeed, equipHull, equipAttack, equipCargo } from './equipment'
import { berufungAttack } from './berufung'
import { herdSpeedMult } from './herds'
import { specAttack, specSpeed } from './p9branch'

export interface FleetMults { speed: number; hull: number; attack: number; shield: number; cargo: number }

export function baseFleetMults(state: PlayerState, opt: { droneOnly: boolean; herdProjects?: Parameters<typeof herdSpeedMult>[0]; berufung?: string }): FleetMults {
  return {
    speed: fleetSpeedMult(state.genes, opt.droneOnly) * herdSpeedMult(opt.herdProjects) * relicSpeed(state.relics) * equipSpeed(state.equipment) * warpSpeed(state.buildings.warpkern) * specSpeed(state.spec),
    hull: hullMult(state.genes) * relicHull(state.relics) * equipHull(state.equipment),
    attack: attackMult(state.genes) * equipAttack(state.equipment) * berufungAttack(opt.berufung) * specAttack(state.spec),
    shield: shieldMult(state.genes),
    cargo: cargoMult(state.genes) * equipCargo(state.equipment) * tractorCargo(state.buildings.traktor),
  }
}
