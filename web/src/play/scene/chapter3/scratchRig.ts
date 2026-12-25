import type { Acts } from '../acts.ts'
import { drawLimb } from '../grip/limbRig.ts'
import { type Point, curve, open } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { drawDogFace } from './dogRig.ts'
import { type ScratchPose, pose } from './scratch.ts'

const n = (v: number) => v.toFixed(1)
const mix = (a: Point, b: Point, k: number): Point => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]

const dot = (x: number, y: number, rx: number, ry: number) => (
  `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`
)
/** 발자국 하나: 큰 볼록살과 발가락 셋 */
const print = (x: number, y: number, k = 1) => (
  dot(x, y + 3.5 * k, 6.4 * k, 5 * k) + dot(x - 7 * k, y - 4 * k, 2.4 * k, 3 * k) + dot(x, y - 7 * k, 2.5 * k, 3.1 * k) + dot(x + 7 * k, y - 4 * k, 2.4 * k, 3 * k)
)
/** 벽의 발자국 자리. 바라는 수를 넘으면 삐뚤게 이어 찍힌다 */
const spot = (i: number, want: number): Point => (i < want ? [237 + i * 25, 22] : [240 + ((i - want) % 4) * 22, 43 + (i % 2) * 6])

function draw(rig: Rig, p: ScratchPose, want: number, time: number): void {
  drawDogFace(rig, p)
  const t = clamp(p.tangle, 0, 1.1)
  const jolt = Math.max(0, p.kick)
  // 엉키면 머리가 방석에서 미끄러진다
  rig.place('dog-head', {
    x: 62 - t * 10, y: 72 + p.breath * 0.7 - jolt * 1.5 + t * 21, turn: -8 + p.wag * 3 - t * 34, sx: 1.12, sy: 1.12,
  })
  rig.place('body', { x: p.rub * 1.5, turn: -jolt * 1.2 + t * 5, sy: 1 + p.breath * 0.008 + p.joy * 0.012, ox: 160, oy: 146 })
  drawLimb(rig, 'wag', open(curve([[226, 138], [250, 143], [270, 139 - p.wag * 2], [280 + p.wag * 3, 125 - p.wag * 3]], 5)))

  const fore = p.joy * 4 + p.rub * 1.5
  drawLimb(rig, 'fore-far', open(curve([[136, 92], [139 + fore, 66 - t * 6], [151 + fore, 66 - t * 14]], 5)))
  drawLimb(rig, 'fore', open(curve([[120, 100], [118 - fore * 0.5, 73 - t * 6], [131, 71 + fore * 0.6 - t * 20]], 5)))

  // 뒷발은 접었다가 벽 쪽으로 뻗는다. 엉키면 두 발이 꼬인다
  const k = p.kick * p.power
  const knee = mix(mix([236, 84], [246, 86], k), [238, 94], t)
  const foot = mix(mix([255, 97], [285, 70], p.toe * p.power), [270, 72], t)
  drawLimb(rig, 'hind', open(curve([[212, 116], knee, foot], 6)))
  drawLimb(rig, 'hind-far', open(curve([[222, 122], mix([250, 112], [262, 102], t), mix([271, 126], [240, 64], t)], 6)))
  // 몸통에 붙은 자리의 테두리를 가린다
  rig.path('joint', 'M212 116h0')
  rig.path('joint-fore', 'M120 101h0')
  const turn = Math.atan2(foot[1] - knee[1], foot[0] - knee[0])
  const on = (x: number, y: number): Point => [foot[0] + x * Math.cos(turn) - y * Math.sin(turn), foot[1] + x * Math.sin(turn) + y * Math.cos(turn)]
  rig.path('pad', dot(...on(1, 0), 3, 3) + dot(...on(5.6, -4), 1.4, 1.4) + dot(...on(7, 0), 1.4, 1.4) + dot(...on(5.6, 4), 1.4, 1.4))
  rig.show('whoosh', clamp(jolt * 1.4 - 0.4) * (1 - clamp(t)))
  rig.path('whoosh', 'M262 98q9 -3 14 -9M270 106q12 -5 18 -14M257 88q5 -2 8 -5')

  let slots = ''
  let marks = ''
  for (let i = 0; i < want; i++) if (i >= p.prints) slots += print(...spot(i, want))
  for (let i = 0; i < Math.min(p.prints, 9); i++) marks += print(...spot(i, want), i === p.prints - 1 ? 1 + p.stamp * 0.35 : 1)
  rig.path('slots', slots || 'M0 0')
  rig.path('prints', marks || 'M0 0')

  // 손가락을 오므렸다 펴며 배를 긁는다
  const hx = 180 + p.rub * 9
  const hy = lerp(-80, 19, p.hand) + p.rub * 1.5
  const at = (x: number, y: number): Point => [hx + x, hy + y]
  rig.place('hand', { x: hx, y: hy })
  rig.place('hand-back', { x: hx, y: hy })
  for (let i = 0; i < 4; i++) {
    const x = -17 + i * 11.5
    const curl = p.rub * 12 + Math.abs(i - 1.5) * -1.5
    drawLimb(rig, `claw${i}`, open(curve([at(x, 30), at(x - 6 + p.rub * 6, 42), at(x - 9 + curl, 53 - Math.abs(i - 1.4) * 1.4)], 4)))
  }
  drawLimb(rig, 'thumb', open(curve([at(18, 12), at(29, 24), at(27 - p.rub * 4, 38)], 4)))
  rig.show('itch', p.rub * p.hand * 1.5)
  rig.path('itch', 'M207 71q6 3 5 9M214 68q7 4 6 11')

  // 어지러우면 머리 위에서 별이 돈다
  rig.show('stars', p.dizzy)
  rig.path('stars', p.dizzy < 0.05 ? 'M0 0' : [0, 1, 2].map((i) => {
    const a = time * 2.2 + (i * 2 * Math.PI) / 3
    const [x, y] = [34 + Math.cos(a) * 28, 27 + Math.sin(a) * 8]
    const r = 5.6 + Math.sin(a) * 1.2
    return `M${Array.from({ length: 10 }, (_, j) => {
      const b = -Math.PI / 2 + (j * Math.PI) / 5
      const q = j % 2 ? r * 0.42 : r
      return `${n(x + Math.cos(b) * q)} ${n(y + Math.sin(b) * q)}`
    }).join('L')}Z`
  }).join(''))
}

export function drawScratch(rig: Rig, acts: Acts, time: number): void {
  draw(rig, pose(acts, time), acts.want.out, time)
}
