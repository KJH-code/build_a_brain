import type { Rig } from '../rig.ts'

export function drawLimb(rig: Rig, name: string, d: string): void {
  rig.path(`${name}-edge`, d)
  rig.path(`${name}-fill`, d)
}
