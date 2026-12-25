import type { Acts } from './acts.ts'
import { pose, wave } from './heart.ts'
import { type Point, open } from './ink.ts'
import type { Rig } from './rig.ts'

const LEFT = 14
const WIDTH = 284
const BASE = 143

export function drawHeart(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  const { squeeze: k, sag } = p
  rig.place('ventricles', {
    x: sag * 2, y: k * -3 + sag * 5, turn: -k * 5 + sag * 9, sx: 1 - k * 0.15 + sag * 0.07, sy: 1 - k * 0.12 - sag * 0.14, ox: 160, oy: 50,
  })
  rig.place('atria', { y: sag * 3, sx: 1 + k * 0.06, sy: 1 + k * 0.07 - sag * 0.12, ox: 158, oy: 48 })
  rig.place('trunk', { y: k * -1.5 + sag * 2, sx: 1 + p.vessel * 0.1, sy: 1 + p.vessel * 0.07 - sag * 0.05, ox: 166, oy: 54 })
  rig.place('vessels', { y: sag * 2, sx: 1 + p.vessel * 0.05, sy: 1 + p.vessel * 0.03, ox: 164, oy: 50 })
  rig.show('strain', p.strain)

  const step = WIDTH / (acts.end + 2)
  const x = (t: number) => LEFT + (t + 1) * step
  const counts = new Map(acts.outputs.beat.map(({ t, n }) => [t, n]))
  const y = (t: number) => BASE - 21 * wave(counts.get(Math.floor(t)) ?? 0, t - Math.floor(t))
  const line: Point[] = []
  // 꺾이는 점마다 찍어야 뾰족한 끝이 잘리지 않는다
  for (let t = -1; t <= p.pen; t++) {
    for (const s of counts.has(t) ? [0, 0.1, 0.18, 0.32, 0.46, 0.56, 0.7, 0.86] : [0]) if (t + s <= p.pen) line.push([x(t + s), y(t + s)])
  }
  line.push([x(p.pen), y(p.pen)])
  rig.path('ecg', open(line))
  rig.place('pen', { x: x(p.pen), y: y(p.pen) })
  let grid = `M${LEFT} ${BASE}H${LEFT + WIDTH}`
  for (let t = 0; t <= acts.end + 1; t++) grid += `M${x(t).toFixed(1)} ${BASE + (t === acts.settle ? -10 : 2)}V${BASE + 4}`
  rig.path('grid', grid)
  rig.text('mark', String(acts.settle))
  rig.place('mark', { x: x(acts.settle), y: BASE + 14 })
}
