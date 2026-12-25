import type { Acts } from '../acts.ts'
import { type Point, area, curve, hatch, open, stroke } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { pose } from './dog.ts'

const SHOULDER: Point = [36, 106]
const UPPER = 80
const FORE = 78

/** 어깨와 손목 사이에서 아래로 꺾이는 팔꿈치 */
function elbowOf([sx, sy]: Point, [wx, wy]: Point): Point {
  const far = Math.hypot(wx - sx, wy - sy)
  const long = Math.min(far, UPPER + FORE - 0.5)
  const [ux, uy] = [(wx - sx) / far, (wy - sy) / far]
  const along = (long * long + UPPER * UPPER - FORE * FORE) / (2 * long)
  const down = Math.sqrt(Math.max(0, UPPER * UPPER - along * along))
  return [sx + ux * along - uy * down, sy + uy * along + ux * down]
}

/** 힘줄에서 힘줄까지 가운데가 부푼 근육. out 은 뼈에서 벗어난 쪽(1 아래, -1 위) */
function belly(a: Point, b: Point, out: number, thick: number): { face: string; edge: string; fibers: string; ends: string } {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]
  const line = (side: number): Point[] => Array.from({ length: 19 }, (_, i) => {
    const s = i / 18
    const swell = Math.sin(Math.PI * clamp((s - 0.06) / 0.88)) ** 1.4
    const off = out * (3 + thick * 0.72 * swell) + side * (1.6 + thick * 0.72 * swell)
    return [lerp(a[0], b[0], s) + nx * off, lerp(a[1], b[1], s) + ny * off]
  })
  const [low, high] = [line(1), line(-1)]
  let fibers = ''
  for (const k of [-0.68, -0.38, -0.06, 0.26, 0.58]) fibers += open(line(k).slice(4, 15))
  return {
    face: area([...low, ...high.toReversed()]),
    edge: stroke(low, 2.6, 'even') + stroke(high, 2.2, 'even'),
    fibers,
    ends: hatch(low, high, 5, { lo: 0.02, hi: 0.14 }) + hatch(low, high, 5, { lo: 0.87, hi: 0.98 }),
  }
}

export function drawDog(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  const recoil = p.back
  const shoulder: Point = [SHOULDER[0] - recoil * 10, SHOULDER[1] - recoil * 4]
  const wrist: Point = [p.wristX - p.push * clamp(p.palm) + p.jitter * 2.6, p.wristY + p.jitter * 1.6]
  const elbow = elbowOf(shoulder, wrist)
  const far = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]) || 1
  const [fx, fy] = [(wrist[0] - elbow[0]) / far, (wrist[1] - elbow[1]) / far]

  const bone = Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1])
  const [bx, by] = [(-(elbow[1] - shoulder[1]) / bone) * 4, ((elbow[0] - shoulder[0]) / bone) * 4]
  rig.path('dog-bone', area([
    [shoulder[0] + bx, shoulder[1] + by], [elbow[0] + bx, elbow[1] + by], [elbow[0] - bx, elbow[1] - by], [shoulder[0] - bx, shoulder[1] - by],
  ]))
  // 펴는 근육은 팔꿈치 뒤 끝에, 굽히는 근육은 아래팔 안쪽에 붙는다
  const back: Point = [elbow[0] - fx * 5 - fy * 5, elbow[1] - fy * 5 + fx * 5]
  const inner: Point = [elbow[0] + fx * 16 + fy * 6, elbow[1] + fy * 16 - fx * 6]
  const extend = belly([shoulder[0] - 2, shoulder[1] + 5], back, 1, lerp(9, 17, clamp(p.extend, -0.2, 1.4)) + p.push * 0.5)
  const flex = belly([shoulder[0] - 2, shoulder[1] - 5], inner, -1, lerp(7, 15, clamp(p.flex, -0.2, 1.2)))
  for (const [name, m, on] of [['extend', extend, p.extend], ['flex', flex, p.flex]] as const) {
    rig.path(`dog-${name}-face`, m.face)
    rig.path(`dog-${name}-edge`, m.edge)
    rig.path(`dog-${name}-fibers`, m.fibers)
    rig.path(`dog-${name}-ends`, m.ends)
    rig.show(`dog-${name}-tint`, on * 0.9)
    rig.path(`dog-${name}-tint`, m.face)
  }

  // 아래팔과 손
  const side = (w0: number, w1: number, w2: number): Point[] => curve([
    [elbow[0] - fx * 4 - fy * w0, elbow[1] - fy * 4 + fx * w0],
    [elbow[0] + fx * 24 - fy * w1, elbow[1] + fy * 24 + fx * w1],
    [wrist[0] - fy * w2, wrist[1] + fx * w2],
  ])
  const [low, high] = [side(9, 13, 7), side(-8, -11, -7)]
  rig.path('dog-fore-face', area([...low, ...high.toReversed()]))
  rig.path('dog-fore-edge', stroke(low, 2.6, 'even') + stroke(high, 2.4, 'even'))
  rig.path('dog-fore-shade', hatch(low, high, 20, { lo: 0.1, hi: 0.95, to: 0.42 }))
  rig.place('dog-hand', { x: wrist[0], y: wrist[1], turn: lerp(112, 4, p.palm) + p.jitter * 4 })

  // 팔이 제자리에 있을 때만 이름표가 맞는다
  const steady = clamp(p.palm) * (1 - clamp(p.tongue * 1.6 - 0.6))
  rig.show('dog-names', steady)

  rig.show('dog-shake', clamp(p.shake) * 1.2)
  rig.place('dog-shake', { x: elbow[0], y: elbow[1] })

  // 사람
  rig.place('dog-man', { x: -recoil * 14 + clamp(p.wink) * clamp(1 - recoil) * 3 - p.jitter, y: 0, turn: -recoil * 9, ox: 0, oy: 110 })
  rig.show('dog-eye-open', 1 - p.wink)
  rig.show('dog-eye-shut', p.wink)
  const grin = p.smile
  rig.path('dog-mouth', grin < -0.4 ? 'M55 60L40 58V65L53 66ZM50 59.500V65.500M45 59V65.500' : `M54 60Q47 ${(61 + grin * 6).toFixed(1)} ${(42 - grin * 3).toFixed(1)} ${(61 - grin * 5).toFixed(1)}`)
  rig.show('dog-wet', p.wet * (1 - p.tongue) * 1.3)
  rig.show('dog-sweat', clamp(p.shake))

  // 강아지
  const squeeze = 1 - 0.1 * clamp(p.squash)
  rig.place('dog-dog', { x: p.dogX - p.push + p.jitter, y: p.dogY, turn: p.dogTurn, sx: squeeze, sy: 2 - squeeze })
  rig.place('dog-ear', { x: 30, y: -72, turn: p.ear * 9 - p.run * 24 + p.whine * 14 })
  rig.place('dog-tail', { x: 178, y: 26, turn: p.wag * 18 })
  const lick = clamp(p.tongue)
  const wave = Math.sin(time * 9) * 3 * lick
  // 다물 때는 혀끝이 입 밖으로 늘어지고, 핥을 때는 뺨까지 뻗는다
  const reach = (x: number, y: number, toX: number, toY: number): Point => [lerp(x, toX, lick), lerp(y, toY, lick)]
  const tongue = curve([[-14, -33], reach(-26, -33, -46, -28), reach(-33, -25, -78, -26 + wave * 0.5), reach(-34, -9, -104, -40 + wave)], 12)
  // 뿌리는 좁고 끝은 넓고 둥글다
  const flat = (side: number): Point[] => tongue.map(([x, y], i): Point => {
    const k = i / (tongue.length - 1)
    const [px, py] = tongue[Math.max(0, i - 1)]
    const [qx, qy] = tongue[Math.min(tongue.length - 1, i + 1)]
    const long = Math.hypot(qx - px, qy - py) || 1
    const half = side * lerp(4, 7.5, k) * Math.sqrt(1 - clamp((k - 0.82) / 0.18) ** 2)
    return [x - ((qy - py) / long) * half, y + ((qx - px) / long) * half]
  })
  rig.path('dog-tongue', area([...flat(1), ...flat(-1).toReversed()]))
  rig.path('dog-tongue-line', open(tongue.slice(8, -7)))
  rig.place('dog-jaw', { x: -2, y: -34, turn: -lick * 13 })
  rig.show('dog-eye', 1 - clamp(p.squash) - p.whine)
  rig.show('dog-squint', p.squash)
  rig.show('dog-plead', p.whine)
  rig.show('dog-whine', p.whine)
}
