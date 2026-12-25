import type { Acts } from '../acts.ts'
import { type Point, area, curve, open, stroke } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { MOUTH, pose } from './frog.ts'

/** 물결 모양의 윙 소리. 뒤로 갈수록 잦아든다 */
const hum = (x: number, y: number, dir: number, long: number, phase: number): string => open(
  Array.from({ length: 15 }, (_, i): Point => {
    const s = i / 14
    return [x + dir * s * long, y + Math.sin(s * 14 + phase) * 4.5 * Math.sin(Math.PI * Math.min(1, s * 1.1))]
  }),
)

export function drawFrog(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  rig.place('frog-body', { sy: 1 + p.throat * 0.008, ox: 80, oy: 146 })
  rig.place('frog-throat', { sx: 1 + p.gulp * 0.22, sy: 1 + p.throat * 0.05 + p.gulp * 0.42, ox: 112, oy: 102 })
  // 윗머리는 들리고 아래턱은 내려간다. 돌쩌귀는 입꼬리다
  rig.place('frog-top', { turn: -p.gape * 11 - p.perch * 3, ox: 76, oy: 98 })
  rig.place('frog-jaw', { turn: p.gape * 9, ox: 76, oy: 98 })

  rig.place('frog-pupil', { x: 113 + p.lookX * 6, y: 48 + p.lookY * 6, sx: 1 + p.wide * 0.3, sy: 1 + p.wide * 0.3 })
  rig.place('frog-eye', { sx: 1 + p.wide * 0.1, sy: 1 + p.wide * 0.1, ox: 113, oy: 64 })
  // 눈꺼풀은 눈알의 위에서 내려온다
  const shut = clamp(p.lid) * 0.94
  const half = Math.acos(1 - 2 * shut)
  rig.path('frog-lid', shut < 0.03 ? 'M0 0' : area([
    ...Array.from({ length: 17 }, (_, i): Point => {
      const a = -Math.PI / 2 - half + (half * i) / 8
      return [113 + Math.cos(a) * 17, 48 + Math.sin(a) * 17]
    }),
    [113, 48 - 17 * Math.cos(half) + 5 * Math.sin(half)],
  ]))
  rig.show('frog-happy', p.content)
  rig.place('frog-drum', { sx: 1 + p.drum * 0.12 * Math.sin(time * 40), sy: 1 + p.drum * 0.12 * Math.sin(time * 40), ox: 80, oy: 82 })
  rig.show('frog-drum-ring', p.drum)

  rig.show('frog-inside', p.gape * 8)

  // 혀
  const [mx, my] = MOUTH
  const wave = p.knot * 15
  const far = Math.hypot(p.tipX - mx, p.tipY - my) || 1
  const [nx, ny] = [-(p.tipY - my) / far, (p.tipX - mx) / far]
  const line = curve(Array.from({ length: 9 }, (_, i): Point => {
    const s = i / 8
    const bend = Math.sin(s * Math.PI * 3.6) * wave * Math.sin(Math.PI * s) - Math.sin(Math.PI * s) * (1 - p.limp) * 6
    const hang = Math.sin(Math.PI * s) * p.limp * 15
    return [lerp(mx - 24, p.tipX, s) + nx * bend + hang, lerp(my + 3, p.tipY, s) + ny * bend - hang * 0.6]
  }), 5)
  const on = p.tongue > 0.04 || p.limp > 0
  rig.show('frog-tongue', on ? 1 : 0)
  rig.path('frog-tongue-body', stroke(line, 8, 'even'))
  rig.place('frog-tip', { x: p.tipX, y: p.tipY, turn: (Math.atan2(p.tipY - line[line.length - 4][1], p.tipX - line[line.length - 4][0]) * 180) / Math.PI })

  rig.show('frog-fly', p.fly)
  rig.place('frog-fly', { x: p.flyX, y: p.flyY, turn: p.flyTurn, sx: 1.25, sy: 1.25 })
  const beat = Math.sin(time * 37) * p.wing
  rig.place('frog-wing', { x: 1, y: -5, turn: lerp(16, -6, p.wing) + beat * 26 })
  rig.place('frog-wing-far', { x: -1, y: -5, turn: lerp(4, -42, p.wing) - beat * 26 })
  rig.show('frog-leaf', p.leaf)
  rig.place('frog-leaf', { x: p.leafX, y: p.leafY, turn: p.leafTurn, sx: 1.15, sy: 1.15 })

  rig.show('frog-buzz', p.buzz)
  const phase = time * 17
  rig.path('frog-buzz', p.buzz === 0 ? 'M0 0' : [
    hum(p.buzzX - 24, p.buzzY - 7, -1, 34, phase), hum(p.buzzX - 26, p.buzzY + 8, -1, 26, phase + 2), hum(p.buzzX + 24, p.buzzY - 2, 1, 24, phase + 1),
  ].join(''))
  rig.show('frog-sweat', p.sweat)
  rig.place('frog-sweat', { y: p.sweat * 6 })
}
