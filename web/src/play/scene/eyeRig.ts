import type { Acts } from './acts.ts'
import { type EyePose, GAZE, pose } from './eye.ts'
import { type Point, area, bezier, curve, hatch, stroke } from './ink.ts'
import { clamp, lerp } from './motion.ts'
import type { Rig } from './rig.ts'

type Bend = readonly [Point, Point, Point, Point]
const UPPER: Bend = [[62, 97], [94, 36], [198, 26], [248, 86]]
const LOWER: Bend = [[62, 97], [106, 132], [202, 128], [248, 86]]
const CREASE: Bend = [[56, 84], [90, 20], [204, 8], [258, 74]]
const CREASE_SHUT: Bend = [[58, 86], [98, 44], [200, 34], [256, 76]]

const mix = (a: Bend, b: Bend, k: number) => a.map((p, i): Point => (
  [lerp(p[0], b[i][0], k), lerp(p[1], b[i][1], k)]
)) as unknown as Bend

/** 속눈썹 하나: 뿌리에서 휘어 나가는 끝이 뾰족한 획 */
const lash = ([x, y]: Point, dx: number, dy: number, width: number) => (
  stroke(curve([[x, y], [x + dx * 0.38, y + dy * 0.62], [x + dx, y + dy]], 4), width, 'fade')
)

function draw(rig: Rig, p: EyePose): void {
  const shut = clamp(p.lid, -0.3, 1)
  const push = p.squeeze * 9 + Math.max(0, p.lid - 1) * 20
  const low = mix(LOWER, [LOWER[0], [106, 122], [202, 118], LOWER[3]], push / 10)
  const top = bezier(mix(UPPER, low, shut))
  const bottom = bezier(low)
  const crease = bezier(mix(CREASE, CREASE_SHUT, clamp(shut + p.squeeze * 0.4, -0.3, 1.4)))
  const gap = area([...top, ...bottom.toReversed()])
  rig.path('gap', gap)
  // 넓이가 없는 오림틀은 브라우저가 무시한다. 다 감으면 눈알을 감춘다
  rig.show('ball', shut > 0.97 ? 0 : 1)
  rig.path('white', gap)
  rig.path('skin', area([...crease, ...top.toReversed()]))
  rig.path('crease', stroke(crease, 1.9 + p.squeeze))
  rig.path('fold', shut > 0.05 ? hatch(top, crease, 26, { lo: 0.1, hi: 0.95, from: 0.06, to: 0.12 + 0.5 * shut }) : 'M0 0')
  rig.path('upper', stroke(top, 4.6))
  rig.path('lower', stroke(bottom, 1.7))
  rig.path('shade', hatch(top, bottom, 34, { lo: 0.08, hi: 0.95, to: 0.17, lean: 0.01 }))

  const flip = clamp(p.lash, -0.4, 1.15)
  let lashes = ''
  for (let i = 0; i < 17; i++) {
    const s = 0.07 + (i / 16) * 0.9
    const root = top[Math.round(s * 24)]
    const long = 13 + 13 * s + (i % 2) * 3
    // 먼지가 스친 바깥쪽 속눈썹이 차례로 떨린다
    const sway = p.brush * Math.sin(p.brush * 9 + i * 0.8) * 5 * clamp((s - 0.4) * 3)
    lashes += lash(root, (s - 0.42) * 34 + sway, lerp(-long, long * 0.8, flip) + sway * 0.4, 2.3)
  }
  rig.path('lashes', lashes)
  let small = ''
  for (let i = 0; i < 13; i++) {
    const s = 0.24 + (i / 12) * 0.7
    small += lash(bottom[Math.round(s * 24)], (s - 0.45) * 16, 6 + (i % 3) * 1.6, 1.2)
  }
  rig.path('lowlash', small)

  rig.place('iris', { x: GAZE[0] + p.lookX, y: GAZE[1] + p.lookY })
  rig.place('pupil', { sx: p.pupil, sy: p.pupil })
  rig.place('brow', { y: 4 + p.frown * 9 + Math.min(0, p.lid) * 18 + clamp(p.lid) * 3, turn: -p.frown * 5, ox: 160, oy: 20 })
  rig.path('wrinkle', [
    'M262 78q12 -8 24 -10', 'M264 86q14 -1 26 3', 'M260 94q12 5 22 13', 'M52 88q-6 -6 -6 -14', 'M50 98q-8 0 -13 -5',
    'M98 136q36 14 84 8',
  ].join(''))
  rig.show('wrinkle', p.squeeze * 1.4)

  rig.show('tear', p.tear * 3)
  rig.place('tear', { x: 214, y: 121 + p.tear * 8, sx: 0.4 + p.tear * 0.8, sy: 0.4 + p.tear * 0.9 })
  rig.show('dust', p.dust)
  rig.place('dust', { x: p.dustX, y: p.dustY, turn: p.dustTurn, sx: 1.15, sy: 1.15 })
  rig.show('flick', p.flick)
  rig.path('flick', 'M-4 -9l3 -12M5 -4l10 -8M8 6l13 -1')
  rig.place('flick', { x: p.flickX, y: p.flickY })
}

/** 지나온 자리에 남는 점들 */
function trail(acts: Acts, time: number): string {
  let d = ''
  for (let k = 2; k <= 9; k++) {
    const at = time - k * 0.17
    if (at < -1) break
    const { dustX: x, dustY: y, dust } = pose(acts, at)
    const r = dust * (1.5 - k * 0.12)
    if (r > 0.1) d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`
  }
  return d || 'M0 0'
}

export function drawEye(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  draw(rig, p)
  rig.path('trail', p.dust > 0.05 ? trail(acts, time) : 'M0 0')
}
