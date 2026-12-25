import { clamp } from '../motion.ts'
import type { Rig } from '../rig.ts'

export interface Face {
  /** 0 감음, 1 뜸 */
  eyes: number
  lookX: number
  lookY: number
  /** 감은 눈이 1 이면 웃는 모양, 0 이면 자는 모양이다 */
  glad: number
  /** 1 시무룩한 눈썹, -1 힘준 눈썹 */
  worry: number
  /** -1 울상, 1 웃음 */
  smile: number
  /** 입을 벌린 정도 */
  gape: number
  tear: number
}

const n = (v: number) => v.toFixed(2)

export function drawFace(rig: Rig, f: Face): void {
  const open = clamp(f.eyes)
  rig.show('baby-open', open > 0.15 ? 1 : 0)
  rig.place('baby-open', { x: f.lookX, y: f.lookY, sy: Math.max(0.15, open), oy: -1 })
  rig.show('baby-shut', open > 0.15 ? 0 : 1)
  const bow = 4 - f.glad * 9
  rig.path('baby-shut', [-12, 12].map((x) => `M${x - 5} ${n(f.glad * 2)}q5 ${n(bow)} 10 0`).join(''))
  const lift = -f.worry * 3
  rig.path('baby-brow', [-1, 1].map((side) => (
    `M${side * 17} ${n(-12 - lift * 0.6)}Q${side * 12} ${n(-15)} ${side * 7} ${n(-12 + lift)}`
  )).join(''))
  // 입꼬리와 입술의 가운데를 따로 움직인다
  const wide = 7 + Math.abs(f.smile) * 2 - f.gape * 2
  const corner = 14 - f.smile * 2
  const top = 14 + f.smile * 4 - f.gape * 4
  rig.path('baby-mouth', `M${n(-wide)} ${n(corner)}Q0 ${n(top)} ${n(wide)} ${n(corner)}Q0 ${n(top + 3.4 + f.gape * 19)} ${n(-wide)} ${n(corner)}Z`)
  rig.show('baby-tear', f.tear * 2)
  rig.place('baby-tear', { x: -19, y: 7 + f.tear * 8, sx: 0.5 + f.tear * 0.5, sy: 0.5 + f.tear * 0.5 })
}
