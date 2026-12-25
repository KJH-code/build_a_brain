import type { Acts } from '../acts.ts'
import { type Point, open, stroke } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { drawFace } from './babyRig.ts'
import { pose } from './finger.ts'
import { drawLimb } from './limbRig.ts'

const WRIST: Point = [184, 148]
const SIZE = 1.12
/** 손가락마다 뿌리의 자리, 길이, 벌어진 정도 */
const DIGITS = [[-24, -46, 27, -0.32], [-8, -50, 33, -0.08], [9, -49, 31, 0.13], [24, -44, 24, 0.4]] as const

/** 손가락 하나. 접으면 앞으로 넘어와 손바닥을 덮는다 */
function digit([x, y, long, splay]: typeof DIGITS[number], bend: number): Point[] {
  const turn = bend * 2.75
  const knuckle: Point = [x + long * 0.5 * splay * (1 - bend), y - long * 0.5 * Math.cos(turn * 0.35) * (1 - 0.6 * clamp(bend))]
  const rest = long * lerp(0.55, 1.05, clamp(bend))
  return [[x, y + 3], knuckle, [knuckle[0] + rest * splay * (1 - bend) - 1.5 * bend, knuckle[1] - rest * Math.cos(turn)]]
}

export function drawFinger(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  drawFace(rig, p)
  const held = clamp(p.grip) * (1 - p.slip)
  rig.place('baby-head', { x: 60 + held * p.tug * 3, y: 76 + p.breath * 0.7, turn: 6 + held * p.tug * 4 - p.slip * 5, sx: 1.22, sy: 1.22 })

  // 쥐고 있으면 당기는 쪽으로 팔까지 딸려 간다
  const lean = (held * p.tug * 13 - p.slip * 7 + p.poke * 2.5 + p.breath * 0.6) * (Math.PI / 180)
  const wrist: Point = [WRIST[0] + held * p.tug * 8, WRIST[1] - held * p.tug * 3 + p.poke * 1.5]
  const on = ([x, y]: Point): Point => [
    wrist[0] + SIZE * (x * Math.cos(lean) - y * Math.sin(lean)), wrist[1] + SIZE * (x * Math.sin(lean) + y * Math.cos(lean)),
  ]
  rig.place('palm', { x: wrist[0], y: wrist[1], turn: (lean * 180) / Math.PI, sx: SIZE, sy: SIZE })
  const elbow: Point = [84, 178]
  drawLimb(rig, 'arm', open([elbow, [lerp(elbow[0], wrist[0], 0.6), wrist[1] + 10], [wrist[0] - 1, wrist[1] + 3]]))
  rig.path('arm-crease', `M${(wrist[0] - 27).toFixed(1)} ${(wrist[1] - 7).toFixed(1)}q7 8 5 18M${(wrist[0] - 32).toFixed(1)} ${(wrist[1] - 5).toFixed(1)}q5 8 4 16`)

  const shiver = p.hurt * Math.sin(time * 26) * 1.2
  const tipX = lerp(252, 146, p.near) + p.tug * lerp(4, 15, held) + p.slip * 122 + shiver
  rig.place('finger', { x: tipX, y: 116 - (1 - p.near) * 10 + p.poke * 2 - p.slip * 8, turn: (1 - p.near) * 4 - p.slip * 5 - held * p.tug * 2 })

  let nails = ''
  DIGITS.forEach((d, i) => {
    // 새끼손가락부터 차례로 감긴다. 가만히 있을 때도 조금 굽어 있다
    const bend = clamp(p.grip * 1.18 - (3 - i) * 0.06, 0, 1) + Math.max(0, p.grip - 1) * 0.3 + (1 - clamp(p.grip)) * (0.1 + 0.03 * p.breath * (i % 2 ? 1 : -1) + Math.max(0, p.poke) * 0.08)
    const line = digit(d, bend).map(on)
    drawLimb(rig, `digit${i}`, open(line))
    const [x, y] = line[2]
    nails += `M${(x - 3.6).toFixed(1)} ${(y - 1).toFixed(1)}q0 5 3.6 5q3.600 0 3.600 -5`
  })
  // 편 손가락은 뿌리의 테두리를 가려 손바닥과 이어지게 한다
  rig.path('roots', open(DIGITS.map(([x, y]) => on([x, y + 1]))))
  rig.show('roots', 1 - p.grip * 4)
  rig.path('nails', nails)
  rig.show('nails', (p.grip - 0.6) * 3)
  const t = clamp(p.thumb, 0, 1.2)
  drawLimb(rig, 'thumb', open(([[-25, -20], [lerp(-39, -29, t), lerp(-30, -32, t)], [lerp(-50, -13, t), lerp(-43, -23, t)]] as Point[]).map(on)))

  rig.show('pull', p.tug * (1 - p.hurt))
  const px = tipX + 78
  rig.path('pull', `M${px.toFixed(1)} 84h15m4 0h6M${(px + 8).toFixed(1)} 77h19`)
  rig.show('ouch', p.hurt)
  rig.path('ouch', [-150, -125, -100, -75, -50, -25].map((deg, i) => {
    const a = (deg * Math.PI) / 180
    const [near, far] = [58, i % 2 ? 69 : 77]
    return stroke([[190 + Math.cos(a) * near, 104 + Math.sin(a) * near], [190 + Math.cos(a) * far, 104 + Math.sin(a) * far]], 3.6, 'fade')
  }).join(''))
}
