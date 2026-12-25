import type { Acts, Ending } from '../acts.ts'
import { type Move, clamp, lerp, over, quiver, smooth, swing } from '../motion.ts'
import { type Kind, type Plan, until } from './plan.ts'

const SPIT: Move = { wind: 0.12, reach: 0.12, hold: 0.7, back: 0.5, snap: 1 }
const BITE: Move = { wind: 0, reach: 0.05, hold: 0.12, back: 0.35, snap: 1 }
const SHOW: Move = { wind: 0.1, reach: 0.25, hold: 1.4, back: 0.7, snap: 0.8 }
/** 뱉은 씨앗이 날아가는 틱. 멈춘 위상(0.5)보다 앞이라 멈춘 그림에서는 놓여 있다 */
export const FLY = 0.42
/** 손에 놓인 씨앗을 접시로 옮기는 때와 걸리는 틱 */
export const PASS = 1
const SHIFT = 0.45
/** 그릴 수 있는 씨앗 더미의 크기 */
export const HEAP = 96
export const TRAYS = 4
export const BIRDS = 3

export interface HamsterPose {
  [part: string]: number
  /** 볼에 든 수. 드나드는 동안은 사이값이고, 들어간 순간 조금 넘친다 */
  cheek: number
  /** 볼 속에 보이는 씨앗 */
  held: number
  mouth: number
  /** 빈 볼을 벌려 보이는 정도 */
  show: number
  /** 고개를 젓는 정도 -1..1 */
  shake: number
  lookX: number
  lookY: number
  blink: number
  joy: number
  worry: number
  /** 시작이 없어 딴청을 피우는 정도 */
  idle: number
  breath: number
  hand: number
  handY: number
  /** 기다리다 까딱이는 손가락 */
  drum: number
  /** 접시 위와 접시 밖에 놓인 수 */
  placed: number
  spilt: number
  /** 접시에 씨앗이 떨어질 때의 흔들림 */
  dip: number
  /** 자리가 보이는 정도 */
  slots: number
  /** 쌓인 접시가 줄로 펼쳐진 정도 */
  spread: number
}

/** 지금과 다음의 두 때만 넘겨 준다. 매 틱 오는 신호가 수백 번이어도 셈이 늘지 않는다 */
function beat(list: readonly { t: number }[], time: number, move: Move): number {
  const i = until(list, time)
  // 같은 틱에 여럿이면 마지막 것만 본다
  return swing(list.slice(Math.max(0, i - 1), i + 1), time, move)
}

/** 넘친 수 -> 그리는 씨앗의 수. 조금 넘치면 그대로, 쏟아지면 부풀린다 */
export const heapOf = (spilt: number): number => (spilt <= 6 ? spilt : Math.min(HEAP, 6 + (spilt - 6) * 3))

export function poseOf(kind: Kind, acts: Acts, plan: Plan, finish: Ending, time: number): HamsterPose {
  const { stock, spits, spills, empties, gos, asks, feeds, opens } = plan
  const ask = kind.play === 'ask'
  const at = until(stock, time) - 1
  const change = at < 0 ? null : stock[at]
  const room = at + 1 < stock.length && change ? stock[at + 1].t - change.t : 1
  const cheek = change ? lerp(change.from, change.to, over((time - change.t) / Math.max(0.05, Math.min(0.35, room)))) : 0
  const spat = beat(spits, time, SPIT)
  const mouth = Math.max(clamp(spat), clamp(beat(plan.bites, time + 0.12, BITE)) * 0.7)
  const show = beat(empties, time, SHOW)
  const lastEmpty = empties[until(empties, time) - 1]
  const landed = until(spits, time - FLY)
  const spilt = until(spills, time - FLY)
  // 손에 뱉은 것은 접시로 옮긴 뒤에 센다
  const rest = ask ? PASS + SHIFT : FLY
  const settled = until(spits, time - rest)
  const last = landed > 0 ? spits[landed - 1].t : -Infinity

  // 볼이 비어 0개가 맞는 때도 빈 볼을 보여준다
  const bare = !ask && plan.a === 0 && gos.length > 0 && spits.length === 0 ? over((time - gos[0] - 0.8) / 0.7) : 0
  const glad = finish.ok ? smooth((time - finish.tick) / 0.6) : 0
  const worry = finish.ok ? 0 : smooth((time - (finish.fall ?? finish.tick)) / 0.6)
  const dull = gos.length === 0 && spits.length + empties.length === 0
  const idle = dull ? smooth((time - finish.tick + 0.6) / 0.9) : 0

  let hand = 0
  let handY = REACH
  let drum = 0
  const i = gos.findLastIndex((t) => t <= time + 0.6)
  if (i >= 0) {
    const t = gos[i]
    const { answers } = asks[i] ?? { answers: [] }
    const next = gos[i + 1] ?? Infinity
    const done = ask ? Math.min(answers[0] ? answers[0].t + 1.6 : Infinity, next - 1.2) : t + 0.7
    hand = smooth((time - t + 0.55) / 0.7) * (1 - smooth((time - done) / 0.6))
    handY = ask ? REACH : plan.trays[kind.play === 'again' ? i : 0]?.y ?? 126
    if (ask) drum = Math.sin(time * 5) * smooth((time - t - 3) / 2) * hand
  }

  const p: HamsterPose = {
    cheek,
    held: change ? (time - change.t < 0.1 ? Math.min(change.from, change.to) : change.to) : 0,
    mouth, show: Math.max(clamp(show), bare),
    shake: lastEmpty ? Math.sin((time - lastEmpty.t) * 8) * clamp(show) : bare > 0 ? bare * Math.sin((time - gos[0]) * 5) * 0.6 : 0,
    lookX: 0, lookY: 0,
    blink: smooth(1 - Math.abs(((time + 2) % 11) - 1) / 0.35),
    joy: glad * (1 - idle) * (bare > 0 ? 0 : 1), worry, idle,
    breath: Math.sin(time * 0.9),
    hand, handY, drum,
    placed: settled - until(spills, time - rest), spilt,
    dip: landed > 0 ? quiver(time - last - FLY, 1.4) : 0,
    slots: gos.length > 0 && opens.length > 0 ? smooth((time - opens[0] + 0.2) / 0.6) : 0,
    spread: kind.play !== 'times' ? 1 : gos.length > 0 && opens.length > 0 ? over((time - opens[0] + 0.2) / 0.8) : 0,
  }
  // 눈은 할 일을 본다: 접시, 내민 손, 새
  const watch = Math.max(hand, clamp(1 - (time - last - 1) / 2), smooth((time - (gos[0] ?? Infinity)) / 0.5) * 0.7)
  // 내놓지 않고 버틸 때는 눈길을 돌린다
  const shy = plan.sum < plan.want ? worry : 0
  p.lookX = lerp(lerp(watch, -1, shy), -0.8, idle)
  p.lookY = lerp(lerp(watch * 0.5, -0.8, shy), -1, idle)

  for (let k = 0; k < TRAYS; k++) {
    let came = 0
    if (k < plan.trays.length) {
      const t = kind.play === 'times' ? Math.min(acts.inputs.b[k], opens[k]) : opens[k]
      came = over((time - t + 0.45) / 0.8)
    }
    p[`came${k}`] = came
  }
  for (let k = 0; k < BIRDS; k++) {
    const t = kind.play === 'minus' ? acts.inputs.b[k] : undefined
    p[`bird${k}`] = t === undefined ? 0 : over((time - t + 0.5) / 0.9)
    p[`fed${k}`] = k < feeds.length ? smooth((time - feeds[k] - FLY) / 0.3) : 0
  }
  return p
}

interface Fleck { x: number; y: number; turn: number; half: number }
export const MOUTH = { x: 94, y: 88 }
export const PALM = { x: 180, y: 73 }
const REACH = 78
const PILE = { x: 20, y: 134 }

const arc = (from: { x: number; y: number }, to: { x: number; y: number }, k: number, lift: number, turn: number): Fleck => ({
  x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k) - Math.sin(Math.PI * k) * lift, turn: turn * (1 - k), half: 0,
})

export const birdSpot = (k: number, count: number) => ({ x: 232 + (k - (count - 1) / 2) * 47, y: 50 })

/** 지금 공중에 있는 씨앗. 바로 앞뒤의 몇 개만 본다 */
export function flying(kind: Kind, plan: Plan, heap: readonly { x: number; y: number }[], time: number): Fleck[] {
  const out: Fleck[] = []
  const { spits, bites, slots, feeds } = plan
  const ask = kind.play === 'ask'
  const first = until(spits, time - (ask ? PASS + SHIFT : FLY))
  const end = Math.min(until(spits, time), first + 8)
  for (let i = first; i < end; i++) {
    const { t, slot } = spits[i]
    const u = time - t
    const half = kind.play === 'halves' ? (i % 2 ? 1 : -1) : 0
    if (slot < 0) {
      const spot = heap[Math.min(heap.length, heapOf(until(plan.spills, t))) - 1] ?? heap[0]
      if (u < FLY) out.push({ ...arc(MOUTH, spot, u / FLY, 26, 300), half })
    } else if (!ask) out.push({ ...arc(MOUTH, slots[slot], u / FLY, 24, -360), half })
    else if (u < PASS) out.push(arc(MOUTH, PALM, clamp(u / FLY), 14, -200))
    else out.push(arc(PALM, slots[slot], smooth((u - PASS) / SHIFT), 6, 0))
  }
  const from = until(bites, time - 0.15)
  for (let i = from; i < Math.min(bites.length, from + 4) && bites[i].t < time + 0.5; i++) {
    out.push(arc(PILE, MOUTH, clamp((time - bites[i].t + 0.5) / 0.62), 18, -120))
  }
  for (const [k, t] of feeds.entries()) {
    if (time >= t && time < t + FLY) out.push(arc(MOUTH, { x: birdSpot(k, plan.b).x - 14, y: birdSpot(k, plan.b).y - 2 }, (time - t) / FLY, 16, 240))
  }
  return out
}
