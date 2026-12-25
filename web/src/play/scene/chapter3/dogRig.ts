import { type Point, stroke } from '../ink.ts'
import { clamp } from '../motion.ts'
import type { Rig } from '../rig.ts'

export interface DogFace {
  /** 0 감음, 1 뜸 */
  eyes: number
  /** 놀라 커진 눈 */
  wide: number
  lookX: number
  lookY: number
  /** 감은 눈이 1 이면 웃는 모양이다 */
  glad: number
  /** 1 걱정, -1 힘줌 */
  worry: number
  /** -1 울상, 1 웃음 */
  smile: number
  gape: number
  tongue: number
  dizzy: number
  /** 귀가 들린 정도. 음수면 뒤로 젖혀진다 */
  ears: number
  /** 곤두선 털 */
  bristle: number
}

const n = (v: number) => v.toFixed(1)

export function drawDogFace(rig: Rig, f: DogFace): void {
  const dizzy = f.dizzy > 0.5
  const open = clamp(f.eyes)
  const shut = open < 0.2
  rig.show('dog-dizzy', dizzy ? 1 : 0)
  rig.show('dog-open', dizzy || shut ? 0 : 1)
  rig.show('dog-shut', dizzy || !shut ? 0 : 1)
  for (const side of ['l', 'r']) {
    rig.show(`dog-white-${side}`, f.wide * 2.5)
    rig.place(`dog-white-${side}`, { sx: 0.7 + f.wide * 0.35, sy: 0.7 + f.wide * 0.4 })
    const small = 1 - f.wide * 0.3
    rig.place(`dog-pupil-${side}`, { x: f.lookX, y: f.lookY, sx: small, sy: small * Math.max(0.2, open) })
  }
  rig.path('dog-shut', [-15, 15].map((x) => `M${x - 6} ${n(-5 + f.glad * 3)}q6 ${n(5 - f.glad * 12)} 12 0`).join(''))
  rig.path('dog-brow', [-1, 1].map((side) => (
    `M${side * 21} ${n(-17 + f.worry * 2.5 - f.wide * 4)}Q${side * 15} ${n(-20 - f.wide * 4)} ${side * 9} ${n(-17 - f.worry * 3.5 - f.wide * 4)}`
  )).join(''))
  const up = f.smile * 4
  const low = 18 + Math.max(0, f.smile) * 2
  rig.path('dog-mouth', `M0 12V${n(low - 1.5)}M${n(-13 - Math.abs(f.smile))} ${n(18 - up)}Q-7 ${n(low + 2 + up * 0.7)} 0 ${n(low - 1.5)}Q7 ${n(low + 2 + up * 0.7)} ${n(13 + Math.abs(f.smile))} ${n(18 - up)}`)
  const jaw = low + f.gape * 15
  rig.path('dog-gape', f.gape < 0.03 ? 'M0 0' : `M-9 ${n(low)}Q0 ${n(low - 2)} 9 ${n(low)}Q8 ${n(jaw)} 0 ${n(jaw)}Q-8 ${n(jaw)} -9 ${n(low)}Z`)
  rig.show('dog-tongue', f.tongue * 4)
  rig.place('dog-tongue', { x: 1, y: low + 1, sy: Math.max(0.05, f.tongue), turn: -6 })
  rig.place('dog-ear-l', { x: 25, y: -25, turn: -f.ears * 62 })
  rig.place('dog-ear-r', { x: 25, y: -25, turn: -f.ears * 62 })
  let hair = ''
  if (f.bristle > 0.02) {
    for (let i = 0; i < 25; i++) {
      const a = ((i / 25) * 360 - 90) * (Math.PI / 180)
      const far = 33 + f.bristle * (15 + (i % 3) * 4)
      const at = (r: number, d = 0): Point => [Math.cos(a + d) * r, Math.sin(a + d) * r]
      hair += stroke([at(31), at(far, 0.05)], 5, 'fade')
    }
  }
  rig.path('dog-bristle', hair || 'M0 0')
}
