import { type Point, area, hatch, stroke } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import type { Kind, Plan } from './plan.ts'
import { BIRDS, HEAP, type HamsterPose, TRAYS, birdSpot, flying, heapOf } from './pose.ts'
import { HEAP_SPOTS, face, heapPath, inCheek, loop, seed } from './shapes.ts'

const NONE = 'M0 0'

/** 접시마다의 테두리와 자리. 한 번만 만든다 */
interface Dishes { rims: string[]; slots: string[]; seeds: Map<number, string> }
const dishes = new WeakMap<Plan, Dishes>()

function dishesOf(kind: Kind, plan: Plan): Dishes {
  let kept = dishes.get(plan)
  if (kept) return kept
  const { trays, slots, size } = plan
  const per = trays.length > 0 ? slots.length / trays.length : 0
  const halves = kind.play === 'halves'
  kept = {
    rims: trays.map(({ w }) => {
      const [x, y] = [w / 2, 14.5 * size]
      return `M${-x + 9} ${-y}H${x - 9}Q${x} ${-y} ${x} 0Q${x} ${y} ${x - 9} ${y}H${-x + 9}Q${-x} ${y} ${-x} 0Q${-x} ${-y} ${-x + 9} ${-y}Z`
    }),
    slots: trays.map((tray, r) => slots.slice(r * per, (r + 1) * per).map(({ x }, i) => (
      // 비어 있을 때 달라고 한 칸에는 씨앗의 자리가 없다
      kind.play === 'ask' && !plan.asks[i].full ? '' : seed(x - tray.x, 0, size, 0, halves ? (i % 2 ? 1 : -1) : 0, true)
    )).join('') || NONE),
    seeds: new Map(),
  }
  dishes.set(plan, kept)
  return kept
}

function seedsOn(kind: Kind, plan: Plan, kept: Dishes, placed: number): string {
  let d = kept.seeds.get(placed)
  if (d === undefined) {
    const filled = plan.spits.filter(({ slot }) => slot >= 0).slice(0, placed)
    d = filled.map(({ slot }) => {
      const { x, y } = plan.slots[slot]
      return seed(x, y, plan.size, 0, kind.play === 'halves' ? (slot % 2 ? 1 : -1) : 0)
    }).join('') || NONE
    kept.seeds.set(placed, d)
  }
  return d
}

function drawHead(rig: Rig, p: HamsterPose): void {
  const full = 1 - Math.exp(-Math.max(0, p.cheek) / 2.4)
  const line = face(full, p.breath * 0.5)
  rig.path('face', area(line))
  rig.path('outline', stroke([...line, line[1]], 2.6, 'even'))
  // 볼 아래의 털
  const low = line.slice(24, 34)
  rig.path('fur', hatch(low, low.map(([x, y]): Point => [x - 9, y - 6]), 8))
  const pouch = (side: 1 | -1) => area(loop([[-13, -14], [6, -21], [15, 0], [7, 15], [-12, 12]].map(([x, y]): Point => (
    [90 + side * (35 + full * 14 + x * (0.6 + full * 0.62)), 86 + full * 3 + y * (0.6 + full * 0.55)]
  )), 5))
  rig.path('pouches', pouch(1) + pouch(-1))
  let held = ''
  for (let i = 0; i < Math.min(8, p.held); i++) {
    const { x, y, turn } = inCheek(i, full)
    held += seed(x, y + full * 2, 1.05, turn)
  }
  rig.path('cheekseeds', held || NONE)

  rig.place('head', { turn: p.shake * 5 - p.idle * 5 + p.shake * 2, x: p.shake * 4, y: -p.joy * 3 + p.mouth * 1.5, ox: 90, oy: 110 })
  rig.place('look', { x: p.lookX * 4 + p.shake * 3, y: p.lookY * 1.5 })
  const smile = Math.max(p.joy, p.idle)
  const shut = Math.min(1, p.blink + (smile > 0.5 ? 1 : 0))
  rig.place('eyes', { sy: Math.max(0.08, 1 - shut) * (1 + p.worry * 0.16), sx: 1 + p.worry * 0.1, ox: 90, oy: 56 })
  rig.show('eyes', smile > 0.5 ? 0 : 1)
  rig.show('happy', smile > 0.5 ? 1 : 0)
  rig.place('glint', { x: p.lookX * 2.6, y: p.lookY * 2 })
  const up = 42 - p.worry * 3
  const tilt = p.worry * 5
  rig.path('brows', `M60 ${(up + tilt).toFixed(1)}L75 ${(up - tilt).toFixed(1)}M105 ${(up - tilt).toFixed(1)}L120 ${(up + tilt).toFixed(1)}`)
  rig.show('brows', p.worry)

  // 벌린 입: 뱉을 때는 동그랗고, 빈 볼을 보일 때는 옆으로 넓다
  const gape = Math.max(p.mouth, p.show)
  const rx = 3 + gape * 6 + p.show * 7
  const ry = 1 + gape * 9 + p.show * 2
  rig.path('mouth', `M${(90 - rx).toFixed(1)} 80Q90 ${(80 - ry * 0.35).toFixed(1)} ${(90 + rx).toFixed(1)} 80Q${(90 + rx).toFixed(1)} ${(80 + ry * 1.6).toFixed(1)} 90 ${(80 + ry * 1.7).toFixed(1)}Q${(90 - rx).toFixed(1)} ${(80 + ry * 1.6).toFixed(1)} ${(90 - rx).toFixed(1)} 80Z`)
  rig.show('mouth', gape * 6)
  const curl = lerp(5, -3, p.worry)
  rig.path('lips', `M90 74V79M78 ${(80 - curl * 0.4).toFixed(1)}Q84 ${(80 + curl).toFixed(1)} 90 79Q96 ${(80 + curl).toFixed(1)} 102 ${(80 - curl * 0.4).toFixed(1)}`)
  rig.show('lips', 1 - gape * 3)
  rig.show('sweat', p.worry * 2 - 0.6)
  rig.place('sweat', { y: p.worry * 6 })
  rig.show('note', p.idle * 2 - 1)
  rig.show('cheer', p.joy * 2 - 1)

  // 앞발은 상을 짚고 있다가, 기쁘면 볼에 대고 비었으면 벌려 보인다
  const lift = Math.max(p.joy * 0.8, p.show)
  const spread = p.show * 22 + p.joy * 4
  rig.place('paw-l', { x: 64 - spread, y: 139 - lift * 20 + p.breath * 0.4, turn: -lift * 24 })
  rig.place('paw-r', { x: 116 + spread, y: 139 - lift * 20 + p.breath * 0.4, turn: lift * 24 })
}

export function drawHamster(rig: Rig, kind: Kind, plan: Plan, p: HamsterPose, time: number): void {
  drawHead(rig, p)
  const kept = dishesOf(kind, plan)
  const { trays } = plan
  for (let k = 0; k < TRAYS; k++) {
    const part = `tray${k}`
    if (k >= trays.length) {
      rig.show(part, 0)
      continue
    }
    const { x, y } = trays[k]
    // 곱셈의 접시는 쌓여 있다가 시작이 오면 줄로 펼쳐진다
    const stacked = 134 - k * 7
    rig.path(`${part}-rim`, kept.rims[k])
    rig.path(`${part}-slots`, kept.slots[k])
    rig.show(`${part}-slots`, p.slots)
    rig.show(part, p[`came${k}`] * 3)
    rig.place(part, { x: x + (1 - p[`came${k}`]) * 170, y: lerp(stacked, y, p.spread) + p.dip * 1.2 })
  }
  rig.path('seeds', seedsOn(kind, plan, kept, p.placed))
  // 비었다고 답한 칸: 빗금 하나
  let marks = ''
  if (kind.play === 'ask') {
    let told = 0
    const spots = plan.asks.flatMap(({ full }, i) => (full ? [] : [i]))
    while (told < plan.empties.length && plan.empties[told].t + 0.4 <= time && told < spots.length) {
      const { x, y } = plan.slots[spots[told]]
      marks += `M${x - 7} ${y}a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M${x - 7} ${y + 8}L${x + 7} ${y - 8}`
      told += 1
    }
  }
  rig.path('marks', marks || NONE)

  // 접시를 밀어 놓는 손과 달라고 내미는 손은 같은 손이다
  const ask = kind.play === 'ask'
  const edge = ask ? 196 : 236 + (trays[0]?.w ?? 0) / 2 + 36
  rig.show('hand', p.hand > 0 ? 1 : 0)
  rig.place('hand', { x: lerp(390, edge, p.hand), y: p.handY + (ask ? 4 : 0), turn: p.drum * 3 })

  rig.show('branch', kind.play === 'minus' ? 1 : 0)
  for (let k = 0; k < BIRDS; k++) {
    const here = p[`bird${k}`]
    const fed = p[`fed${k}`]
    rig.show(`bird${k}`, here * 3)
    if (here <= 0) continue
    const { x, y } = birdSpot(k, plan.b)
    const beg = (1 - fed) * Math.sin(time * 4 + k * 2) * 1.6
    rig.place(`bird${k}`, { x: x + (1 - here) * 130, y: y - (1 - here) * 40 + beg, sx: 1 + fed * 0.12, sy: 1 + fed * 0.08 })
    rig.show(`bird${k}-open`, fed > 0.5 ? 0 : 1)
    rig.show(`bird${k}-shut`, fed > 0.5 ? 1 : 0)
  }

  const heap = heapOf(p.spilt)
  rig.path('heap', heapPath(heap))
  // 더미 뒤의 햄스터가 비치지 않게 종이색 산을 깐다
  const tall = heap < 14 ? 0 : clamp(Math.sqrt(heap / HEAP))
  rig.path('mound', tall === 0 ? NONE : `M${(104 - 108 * tall).toFixed(1)} 160V150A${(108 * tall).toFixed(1)} ${(80 * tall).toFixed(1)} 0 0 1 ${(104 + 108 * tall).toFixed(1)} 150V160Z`)

  rig.path('air', flying(kind, plan, HEAP_SPOTS, time).map(({ x, y, turn, half }) => (
    seed(x, y, half === 0 ? 1 : plan.size, turn, half)
  )).join('') || NONE)
}
