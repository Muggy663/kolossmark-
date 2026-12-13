// Herdenangriff: angekündigter Angriff eines Herdenmitglieds, dem sich andere anschließen können.
export interface HerdRaid {
  leaderId: string; owner: string; ownerName: string
  target: string; targetName: string; targetKind: string
  arriveAt: number; system: string | null
  members: string[]; ships: number; createdAt: number
}
/** Höchstens so viele Flotten je Herdenangriff. */
export const JOINT_MAX = 5
