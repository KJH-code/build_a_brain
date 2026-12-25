import type { Acts } from '../acts.ts'
import { type Point, bezier, curve, open } from '../ink.ts'
import { clamp, lerp, smooth } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { drawFace } from './babyRig.ts'
import { type BalloonPose, pose } from './balloon.ts'
import { drawLimb } from './limbRig.ts'

/** 앉은 아기의 엉덩이 */
const SEAT: Point = [92, 146]

function draw(rig: Rig, p: BalloonPose, time: number): void {
  drawFace(rig, p)
  const tip = p.lift * 9
  const rise = p.lift * -36
  const drift = p.lift * 16
  rig.place('baby', { x: drift, y: rise, turn: tip, ox: SEAT[0], oy: SEAT[1] })
  rig.place('baby-head', { x: 92, y: 72 + p.breath * 0.6, turn: 4 + p.wind * 2 - p.lift * 6, sx: 0.98, sy: 0.98 })
  // 앉으면 앞으로 뻗고, 들리면 아래로 늘어져 버둥거린다
  const leg = (x: number, side: number): Point[] => [
    [x, 138], [x + lerp(13, 3, p.lift) + side * 3, lerp(139, 150, p.lift)],
    [x + lerp(27, 4, p.lift) + side * 3 + p.legs * 7 * side, lerp(140, 163, p.lift)],
  ]
  drawLimb(rig, 'leg-far', open(leg(79, -1)))
  const near = leg(101, 1)
  drawLimb(rig, 'leg', open(near))
  rig.path('toes', `M${(near[2][0] + 3).toFixed(1)} ${(near[2][1] - 5).toFixed(1)}q4 1 4 4M${(near[2][0] + 4).toFixed(1)} ${near[2][1].toFixed(1)}q3 1 2 4`)
  drawLimb(rig, 'rest', open([[76, 103], [66, 116], [70 - p.lift * 14, 127 - p.lift * 24]]))

  const tug = p.wind * (1 - clamp(p.away)) * clamp(p.grip)
  const hand: Point = [
    lerp(136, 150, p.arm) + drift + p.lift * 4 + tug * 4 + p.sway * 0.5,
    lerp(122, 98, p.arm) + rise - p.lift * 16 - tug * 3 + p.breath * 0.5 + Math.max(0, p.grip - 1) * 30,
  ]
  const shoulder: Point = [108 + drift + p.lift * 6, 104 + rise]
  drawLimb(rig, 'arm', open(curve([shoulder, [(shoulder[0] + hand[0]) / 2 - 1, (shoulder[1] + hand[1]) / 2 + 6 * (1 - p.lift)], hand], 5)))
  rig.place('hand', { x: hand[0], y: hand[1], turn: 12 })
  const fingers = [-150, -112, -74, -38, 8].map((deg, i) => {
    const a = (deg * Math.PI) / 180
    const far = lerp(i === 4 ? 14 : 17, 6, smooth(p.grip))
    return `M0 0L${(Math.cos(a) * far).toFixed(1)} ${(Math.sin(a) * far).toFixed(1)}`
  }).join('')
  rig.path('hand-line', fingers)
  rig.path('hand-face', fingers)
  rig.show('fist', (p.grip - 0.4) * 3)
  const [cx, cy] = [hand[0] - 12, hand[1] + 3]
  rig.path('cuff', `M${cx.toFixed(1)} ${(cy - 7).toFixed(1)}q5 6 2 14`)

  // 줄 끝은 손에 있거나 풍선을 따라간다
  const end: Point = [hand[0] + p.away * 72 + p.away * p.sway * 2, lerp(hand[1], 98 - p.away * 28, clamp(p.away * 4))]
  const blow = p.wind * 13
  const knot: Point = [
    end[0] + lerp(24, 10, clamp(p.away)) + p.sway * 2.4 + blow - p.lift * 14,
    end[1] - 38 + blow * 0.25 + p.lift * 6 + Math.max(0, p.grip - 1) * 24 * (1 - clamp(p.away)),
  ]
  const loose = 6 + clamp(p.away) * 7 - p.lift * 6 - tug * 5
  const line = bezier([knot, [knot[0] - loose, knot[1] + 14], [end[0] + loose, end[1] - 14], end], 12)
  const tail = curve([end, [end[0] - 3, end[1] + 10], [end[0] + 2 + p.sway, end[1] + 18]], 4)
  const popped = p.pop >= 0
  rig.path('string', popped
    ? open(curve([hand, [hand[0] + 12, hand[1] - 13 + p.pop * 6], [hand[0] + 19, hand[1] + p.pop * 12]], 6))
    : open([...line, ...tail]))
  rig.show('string-in', popped ? 0 : 1 - p.away * 6)
  rig.show('balloon', popped ? 0 : 1)
  rig.place('balloon', { x: knot[0], y: knot[1], turn: 7 + p.sway * 2.5 + blow * 0.7 - p.lift * 6, sx: 0.98, sy: 0.98 })
  let scraps = ''
  if (popped) {
    const [bx, by] = [knot[0] + 6, knot[1] - 30]
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 2 * Math.PI + 0.2
      const [near2, far] = [18 + 14 * smooth(p.pop / 0.3), 30 + (i % 3) * 5 + 14 * smooth(p.pop / 0.3)]
      const at = (r: number, d: number) => `${(bx + Math.cos(a + d) * r).toFixed(1)} ${(by + Math.sin(a + d) * r * 0.85).toFixed(1)}`
      scraps += i % 2 ? `M${at(near2, -0.05)}L${at(far, 0)}L${at(near2, 0.05)}Z` : `M${at(near2, -0.12)}L${at(near2 + 9, -0.05)}L${at(near2 + 7, 0.16)}L${at(near2 - 2, 0.1)}Z`
    }
  }
  rig.path('scraps', scraps || 'M0 0')

  rig.show('wind', p.wind * 0.9)
  rig.path('wind', [[-330, 40], [-190, 84], [-40, 26], [218, 92], [262, 60], [240, 122], [360, 34], [470, 90]].map(([x, y], i) => {
    const slide = Math.sin(time * 1.7 - i * 1.3) * 17
    return `M${(x + slide).toFixed(1)} ${y}q14 -5 26 0t24 -1q8 -3 6 -8q-4 -4 -8 1`
  }).join(''))

  // 깃털은 좌우로 흔들리며 내려와 손등을 스치고 바닥에 눕는다
  const v = p.fallen
  const down = clamp(v / 2.6)
  rig.show('feather', p.feather)
  rig.place('feather', {
    x: v < 0 ? 146 + Math.sin(v * 2.1) * 20 : 146 + 50 * smooth(down) + Math.sin(v * 2.1) * 6 * (1 - down),
    y: v < 0 ? 86 + v * 34 : lerp(86, 144, smooth(down)),
    turn: v < 0 ? Math.cos(v * 2.1) * 20 - 26 : lerp(-6, 4, down) + Math.sin(v * 2.1) * 14 * (1 - down),
  })
  rig.show('tickle', p.tickle)
  rig.path('tickle', `M${(hand[0] + 12).toFixed(1)} ${(hand[1] + 16).toFixed(1)}q4 3 2 7t2 6M${(hand[0] + 1).toFixed(1)} ${(hand[1] + 19).toFixed(1)}q3 3 1 7t1 6`)
}

export function drawBalloon(rig: Rig, acts: Acts, time: number): void {
  draw(rig, pose(acts, time), time)
}
