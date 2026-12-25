import type { Acts } from '../acts.ts'
import { type Point, area, curve, stroke } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { CENTER, type JugglePose } from './juggle.ts'
import { BALLS, planOf } from './plan.ts'

/** 팻말의 칸 */
const CARD = { x: 18, y: 51, gap: 12.5, row: 17 }
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
/** 한 줄에 그리는 점. 바라는 수를 넘치면 팻말 밖으로 나간다 */
const WIDEST = 6

function card(rig: Rig, acts: Acts, tick: number, p: JugglePose): void {
  const { goal, laps } = planOf(acts)
  const left = CARD.x + (Math.max(0, 4 - goal) * CARD.gap) / 2
  let slots = ''
  let dots = ''
  laps.forEach((_, i) => {
    const y = CARD.y + i * CARD.row
    for (let k = 0; k < goal; k++) slots += disc(left + k * CARD.gap, y, 4.6)
    const from = acts.settle + i * 4
    let n = 0
    for (const m of acts.outputs.out) if (m.t >= from && m.t < from + 4 && m.t <= Math.min(tick, acts.end)) n += m.n
    // 0 을 바라는 팻말에는 줄 그은 공이 있어 넘친 점은 그 옆에 찍는다
    for (let k = 0; k < Math.min(n, WIDEST); k++) dots += disc((goal === 0 ? left + 20 : left) + k * CARD.gap, y, 4.6)
  })
  rig.path('slots', slots || 'M0 0')
  rig.path('dots', dots || 'M0 0')
  rig.show('none', goal === 0 ? 1 : 0)
  rig.show('mark', p.counting)
  rig.place('mark', { y: CARD.y + p.lap * CARD.row })
  rig.show('slots', 0.45 + 0.55 * p.counting)
}

function arm(rig: Rig, side: -1 | 1, x: number, y: number, shrug: number): void {
  const name = side < 0 ? 'left' : 'right'
  rig.place(name, { x, y, sx: -side })
  const line = curve([[CENTER + side * 28, 141 - shrug * 5], [CENTER + side * 48, 158], [CENTER + side * 63, 153], [x - side * 1, y + 18]], 6)
  rig.path(`${name}-arm`, stroke(line, 17, 'even'))
  // 줄무늬 소매
  let bands = ''
  for (let i = 3; i < line.length - 1; i += 3) {
    const [ax, ay] = line[i - 1]
    const [bx, by] = line[i + 1]
    const long = Math.hypot(bx - ax, by - ay) || 1
    const [nx, ny] = [(-(by - ay) / long) * 8, ((bx - ax) / long) * 8]
    bands += `M${(line[i][0] - nx).toFixed(1)} ${(line[i][1] - ny).toFixed(1)}L${(line[i][0] + nx).toFixed(1)} ${(line[i][1] + ny).toFixed(1)}`
  }
  rig.path(`${name}-bands`, bands)
}

/** 놀라면 처지고 웃으면 끝이 말려 올라가는 콧수염 */
function moustache(joy: number, shock: number): string {
  const tip = -2 - joy * 7 + shock * 9
  const half = (s: number): Point[] => [
    ...curve([[0, 8], [s * 8, 7], [s * 17, 11 + tip * 0.35], [s * 25, 7 + tip]]),
    ...curve([[s * 25, 7 + tip], [s * 19, 16 + tip * 0.35], [s * 9, 16], [0, 12]]),
  ]
  return area(half(-1)) + area(half(1))
}

export const drawOf = (pose: (acts: Acts, time: number) => JugglePose) => (rig: Rig, acts: Acts, time: number): void => {
  const p = pose(acts, time)
  card(rig, acts, Math.floor(time), p)
  arm(rig, -1, p.leftX, p.leftY, p.shrug)
  arm(rig, 1, p.rightX, p.rightY, p.shrug)
  const lift = p.shrug * 3
  rig.place('body', { y: -lift })
  rig.place('head', { x: CENTER + p.lookX * 1.5, y: 99 - lift * 0.4 + p.squash * 3, turn: p.nod + p.lookX * 4 + p.shrug * 7 })

  const wide = 1 + p.shock * 0.18
  for (const [name, side] of [['eye-l', -1], ['eye-r', 1]] as const) {
    rig.place(name, { x: side * 9, y: -5, sx: wide, sy: wide * (1 - 0.9 * Math.max(p.blink * (1 - p.shock), p.joy * 0.2)) })
    rig.place(`${name}-in`, { x: p.lookX * 2.6, y: p.lookY * 3.2 })
  }
  rig.path('moustache', moustache(p.joy, p.shock))
  rig.path('mouth', area(curve([[-6 - p.joy * 3, 17], [0, 17 + p.joy], [6 + p.joy * 3, 17], [4, 19 + p.shock * 6 + p.joy * 5], [-4, 19 + p.shock * 6 + p.joy * 5], [-6 - p.joy * 3, 17]], 5)))
  rig.place('hat', { y: p.squash * 7, sx: 1 + p.squash * 0.1, sy: 1 - p.squash * 0.38, oy: -15 })
  rig.show('stars', p.stars)
  rig.place('stars', { x: CENTER, y: 52, turn: 14 * Math.sin(time * 5) })

  rig.show('cream', p.cream)
  rig.place('cream', { sx: 0.6 + 0.4 * p.cream, sy: 0.6 + 0.4 * p.cream })
  rig.place('drips', { sy: 0.4 + p.drip * 0.9, oy: 14 })
  rig.show('pie', p.pie)
  // 날 때는 눕고, 얼굴에 닿으면 정면으로 선다
  rig.place('pie', { x: p.pieX, y: p.pieY, turn: lerp(-24, 0, p.cream), sx: lerp(0.8, 1, p.cream) })

  rig.show('gull', p.gull)
  rig.place('gull', { x: p.gullX, y: p.gullY, turn: p.gullTurn, ox: 26 * p.sit, oy: 21 * p.sit })
  const flap = p.wing * (1 - p.sit)
  rig.place('gull-near', { x: 27, y: -4, sy: lerp(flap, -0.42, p.sit), sx: lerp(1, 0.8, p.sit) })
  rig.place('gull-far', { x: 24, y: -4, sy: lerp(flap * 0.85 + 0.12, 0.05, p.sit) })
  rig.show('gull-legs', p.sit)

  for (let i = 0; i < BALLS; i++) {
    const show = p[`show${i}`] ?? 0
    rig.show(`ball${i}`, show)
    if (show > 0) rig.place(`ball${i}`, { x: clamp(p[`x${i}`], -900, 1200), y: clamp(p[`y${i}`], -400, 400), turn: p[`turn${i}`] })
  }
}
