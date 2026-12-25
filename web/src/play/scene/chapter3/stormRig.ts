import type { Acts } from '../acts.ts'
import { drawLimb } from '../grip/limbRig.ts'
import { type Point, area, curve, open, stroke } from '../ink.ts'
import { clamp, lerp, smooth } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { drawDogFace } from './dogRig.ts'
import { type StormPose, pose } from './storm.ts'

/** 강아지 얼굴의 가운데 */
const DOG: Point = [214, 70]
const LEFT = 132
const RIGHT = 292

/** 담요의 윗선. 숨으면 얼굴이 있는 자리가 불룩해진다 */
function edge(x: number, p: StormPose, time: number): number {
  const s = (x - LEFT) / (RIGHT - LEFT)
  const rest = 146 - 33 * Math.min(1, Math.sin(Math.PI * clamp(s)) * 1.7) + 2.4 * Math.sin(x * 0.12)
  const d = (x - DOG[0]) / (54 + p.slam * 12)
  const lump = clamp(p.hide, 0, 1.2) * (1 - p.peek * 0.75) * (39 - p.slam * 4) * Math.exp(-(d ** 4))
  const shake = p.tremble * Math.sin(time * 34 + x * 0.09) * 1.3 * Math.exp(-(d ** 4))
  return rest - lump + shake
}

function draw(rig: Rig, p: StormPose, time: number): void {
  drawDogFace(rig, p)
  const sink = p.hide * 55
  const shudder = p.bristle * Math.sin(time * 30) * 1.2
  rig.place('dog-head', {
    x: DOG[0] + shudder - p.peek * 2, y: DOG[1] + sink + p.breath * 0.7 - p.bristle * 7,
    turn: p.lookX * 1.2 + p.peek * 5, sx: 1.12 + p.slam * (1 - p.peek) * 0.1, sy: 1.12,
  })

  const xs = Array.from({ length: 45 }, (_, i) => LEFT + ((RIGHT - LEFT) * i) / 44)
  const top = xs.map((x): Point => [x, edge(x, p, time)])
    rig.path('blanket', area([[LEFT - 8, 156], ...top, [RIGHT + 6, 156], [RIGHT + 6, 220], [LEFT - 8, 220]]))
  rig.path('blanket-line', stroke([[LEFT - 8, 156], ...top, [RIGHT + 6, 156]], 2.6, 'even'))
  // 줄무늬가 불룩한 모양을 따라 휘어 담요로 읽힌다
  const stripe = (k: number) => open(top.map(([x, y]): Point => [x, lerp(y, 158, k)]))
  rig.path('stripes', stripe(0.36) + stripe(0.74))
  rig.path('stripes-fine', stripe(0.26) + stripe(0.46) + stripe(0.64) + stripe(0.84))
  const fold = [150, 178, 252, 284].map((x, i) => {
    const y = edge(x, p, time)
    return `M${x} ${(y + 3).toFixed(1)}q${i < 2 ? 5 : -5} ${((156 - y) * 0.45).toFixed(1)} ${i < 2 ? -3 : 3} ${((156 - y) * 0.8).toFixed(1)}`
  }).join('')
  rig.path('folds', fold)

  const paws = Math.max(1 - clamp(p.hide * 1.6), p.peek)
  for (const [name, side] of [['paw-l', -1], ['paw-r', 1]] as const) {
    const x = DOG[0] + side * lerp(24, 38, p.peek)
    rig.show(name, paws * 3)
    rig.place(name, { x, y: edge(x, p, time) + 2 + (1 - paws) * 9 - p.bristle * 2, sy: Math.max(0.1, paws), turn: side * 4 })
  }
  // 숨어도 꼬리는 담요 밖에 남아 떤다
  const wag = p.breath * 2 + p.tremble * Math.sin(time * 30) * 2.5
  drawLimb(rig, 'tail', open(curve([[276, 146], [294, 141], [302 + wag * 0.5, 130 - p.bristle * 8], [301 + wag, 116 - p.bristle * 20]], 5)))
  rig.show('shiver', p.tremble)
  rig.path('shiver', 'M156 92q-6 4 -3 10t-3 10M147 100q-5 3 -2 8t-3 8M272 92q6 4 3 10t3 10M281 100q5 3 2 8t3 8')

  rig.show('glow', p.flash)
  rig.show('bolt', p.flash > 0.05 ? 1 : 0)
  rig.place('window', { x: p.boom * 2.4, y: 0, turn: p.boom * 0.8, ox: 62, oy: 45 })
  rig.show('car', p.car < 0 || p.car >= 1 ? 0 : 1)
  rig.place('car', { x: lerp(-50, 170, clamp(p.car)), y: 74 })
  rig.show('flash', p.flash)
  rig.path('flash', ([[123, 14, 143, 8], [124, 34, 150, 33], [123, 54, 143, 59], [123, 74, 137, 83]] as const)
    .map(([a, b, c, d]) => stroke([[a, b], [c, d]], 4, 'fade')).join(''))

  // 천둥은 창에서 강아지 쪽으로 번져 온다
  const k = p.thunder
  let waves = ''
  if (k >= 0) {
    for (let i = 0; i < 3; i++) {
      const r = lerp(4, 62, k) - i * 11
      if (r < 6) continue
      const arc = Array.from({ length: 19 }, (_, j): Point => {
        const a = (-52 + (104 * j) / 18) * (Math.PI / 180)
        const jag = r + (j % 2 ? 2.6 : -2.6) * (0.5 + k * 0.5)
        return [112 + Math.cos(a) * jag, 58 + Math.sin(a) * jag]
      })
      waves += stroke(arc, 2 + k * 2 - i * 0.6)
    }
  }
  rig.path('thunder', waves || 'M0 0')
  rig.show('thunder', k < 1 ? k * 1.5 : Math.abs(p.boom) * 4)

  const u = p.clang
  const hop = u < 0 ? 0 : Math.abs(Math.sin(Math.min(u, 1.4) * (Math.PI / 0.7))) * 13 * Math.exp(-u * 1.6)
  const roll = p.pot >= 1 ? smooth(u / 0.7) : 0
  rig.place('pot', {
    x: 84 + p.pot * 12 + roll * 8 + p.boom, y: lerp(88, 151, p.pot) - hop,
    turn: p.pot * 40 + roll * 140 + (u > 0 ? Math.sin(u * 16) * 9 * Math.exp(-u * 1.8) : 0), oy: -8,
  })
  rig.show('clang', u < 0 ? 0 : 1 - smooth((u - 0.6) / 0.5))
  rig.path('clang', [-165, -138, -110, -82, -54, -26].map((deg, i) => {
    const a = (deg * Math.PI) / 180
    const [near, far] = [31, i % 2 ? 40 : 47]
    return stroke([[102 + Math.cos(a) * near, 138 + Math.sin(a) * near], [102 + Math.cos(a) * far, 138 + Math.sin(a) * far]], 3.8, 'fade')
  }).join(''))
}

export function drawStorm(rig: Rig, acts: Acts, time: number): void {
  draw(rig, pose(acts, time), time)
}
