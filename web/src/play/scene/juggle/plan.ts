import { type Acts, type Ending, counted, tickOf, total } from '../acts.ts'

/** 고리 한 바퀴. 던진 공이 손에 돌아오는 데 걸리는 틱이다 */
export const LAP = 4
/** 한꺼번에 그리는 공의 수. 이보다 많이 던지면 넘친 공은 그리지 않는다 */
export const BALLS = 14

export interface Ball {
  /** 무대에서 던져 준 공이 손에 닿은 틱. 주머니에서 꺼낸 공은 null */
  tap: number | null
  /** 던진 틱들. 모두 LAP 씩 떨어져 있다 */
  throws: number[]
  /** 떨어지거나, 갈매기가 채 가거나, 머리에 맞고 튄 일과 그 틱. 없으면 끝까지 손과 공중에 있다 */
  fate: { kind: 'drop' | 'gull' | 'bonk'; t: number } | null
  side: -1 | 1
  /** 한 틱에 같이 던진 공들이 나란히 서는 자리 */
  lane: number
  /** 손에서 함께 기다리는 공들의 자리 */
  seat: number
  /** 그림의 몇 번째 공인가 */
  slot: number
}

export interface Plan {
  balls: Ball[]
  /** 손마다 던지는 틱 */
  beats: { left: { t: number }[]; right: { t: number }[] }
  /** 세는 동안 한 바퀴마다 던진 수 */
  laps: number[]
  /** 한 바퀴에 바라는 수 */
  goal: number
  gull: { come: number; snatch: number | null; attack: number | null } | null
  finish: Ending
}

/** 홀짝으로 두 손이 번갈아 던진다. 4틱 뒤에는 같은 손이 받는다 */
const sideOf = (t: number): -1 | 1 => (t % 2 === 0 ? -1 : 1)

/** 신호의 틱과 개수에서 공들의 길을 만든다. bonk 는 머리에 떨어질 공을 던지는 틱 */
function follow(acts: Acts, bonk: number | null): Ball[] {
  const balls: Ball[] = []
  const fresh = (tap: number | null): Ball => ({ tap, throws: [], fate: null, side: -1, lane: 0, seat: 0, slot: -1 })
  const waiting = [...acts.inputs.tap]
  let air: Ball[] = []
  const pulses = new Map(acts.outputs.out.map(({ t, n }) => [t, n]))
  for (let t = 0; t <= acts.end; t++) {
    const landed = air.filter((b) => b.throws.at(-1) === t - LAP)
    const n = pulses.get(t) ?? 0
    const up = landed.slice(0, n)
    for (const ball of landed.slice(n)) ball.fate = { kind: 'drop', t }
    while (up.length < n) {
      const ball = fresh(waiting.length > 0 && waiting[0] < t ? waiting.shift()! : null)
      ball.side = sideOf(t)
      while (up.some((b) => b.lane === ball.lane)) ball.lane += 1
      balls.push(ball)
      up.push(ball)
    }
    for (const ball of up) ball.throws.push(t)
    if (t === bonk) up.at(-1)!.fate = { kind: 'bonk', t }
    air = [...air.filter((b) => !landed.includes(b)), ...up].filter((b) => !b.fate)
  }
  // 한 번도 던지지 않은 공은 손에 남는다
  for (const tap of waiting) balls.push({ ...fresh(tap), side: sideOf(tap) })
  return balls
}

/** 갈매기가 채 갈 공: 들고만 있는 공, 없으면 다시 던지지 않는 첫 공 */
function prey(balls: Ball[], come: number): { ball: Ball; t: number } | null {
  const held = balls.find((b) => b.throws.length === 0 && b.tap! <= come)
  if (held) return { ball: held, t: come + 1 }
  const lost = balls.filter((b) => b.fate?.kind === 'drop' && b.fate.t > come).toSorted((a, b) => a.fate!.t - b.fate!.t).at(0)
  // 공이 가장 높이 떴을 때 챈다. 갈매기가 오기 전이면 온 다음에 챈다
  return lost ? { ball: lost, t: Math.max(lost.throws.at(-1)! + 2, come + 1) } : null
}

/** 기다리는 자리와 그림의 자리를 나눠 준다 */
function arrange(balls: Ball[]): void {
  const waits = (b: Ball, t: number) => b.tap !== null && b.tap <= t && t < (b.throws.at(0) ?? b.fate?.t ?? Infinity)
  const tapped = balls.filter((b) => b.tap !== null).toSorted((a, b) => a.tap! - b.tap!)
  tapped.forEach((ball, i) => {
    const taken = tapped.slice(0, i).filter((b) => b.side === ball.side && waits(b, ball.tap!)).map((b) => b.seat)
    while (taken.includes(ball.seat)) ball.seat += 1
  })
  const busy = Array.from({ length: BALLS }, () => -Infinity)
  const born = (b: Ball) => (b.tap === null ? b.throws[0] - 1 : b.tap - 2)
  for (const ball of balls.toSorted((a, b) => born(a) - born(b))) {
    ball.slot = busy.findIndex((until) => until <= born(ball))
    if (ball.slot >= 0) busy[ball.slot] = ball.fate ? ball.fate.t + 4 : Infinity
  }
}

const plans = new WeakMap<Acts, Plan>()

export function planOf(acts: Acts): Plan {
  let plan = plans.get(acts)
  if (!plan) plans.set(acts, plan = make(acts))
  return plan
}

function make(acts: Acts): Plan {
  const marks = counted(acts, 'out')
  const sum = total(marks)
  const want = acts.want.out
  const count = Math.max(1, Math.ceil((acts.end - acts.settle + 1) / LAP))
  const lapOf = (t: number) => Math.floor((t - acts.settle) / LAP)
  const laps = Array.from({ length: count }, (_, i) => total(marks.filter(({ t }) => lapOf(t) === i)))
  const goal = want / count
  const come = acts.inputs.forget?.at(0) ?? null

  // 합이 넘치거나 모자라면 그런 바퀴가 꼭 하나는 있다
  let fall: number | null = null
  if (sum > want) {
    const lap = laps.findIndex((n) => n > goal)
    fall = tickOf(marks.filter(({ t }) => lapOf(t) === lap), Math.floor(goal) + 1)
  } else if (sum < want) {
    fall = Math.min(acts.settle + LAP * laps.findIndex((n) => n < goal) + LAP - 1, acts.end)
  }

  let balls = follow(acts, null)
  const seek = () => {
    const got = come === null ? null : prey(balls, come)
    return got && (sum <= want || got.t <= fall!) ? got : null
  }
  let got = seek()
  const attack = sum > want && come !== null && !got ? fall : null
  if (sum > want && attack === null) {
    balls = follow(acts, fall)
    got = seek()
  }
  if (got) got.ball.fate = { kind: 'gull', t: got.t }
  arrange(balls)

  const beats = (side: number) => acts.outputs.out.filter(({ t }) => sideOf(t) === side).map(({ t }) => ({ t }))
  const plan = {
    balls, laps, goal,
    beats: { left: beats(-1), right: beats(1) },
    gull: come === null ? null : { come, snatch: got?.t ?? null, attack },
  }
  return { ...plan, finish: finishOf(acts, plan, sum, fall) }
}

function finishOf(acts: Acts, { balls, laps, goal, gull }: Omit<Plan, 'finish'>, sum: number, fall: number | null): Ending {
  const want = acts.want.out
  if (fall !== null) {
    const tick = Math.min(acts.end, fall + 2)
    const bad = (text: string): Ending => ({ ok: false, tick, fall, text })
    if (sum > want) {
      if (gull?.attack != null) return bad('공을 채 가지 못한 갈매기가 모자를 쪼았어요')
      return bad(acts.inputs.tap.length === 0 ? '없어야 할 공을 던져서 머리에 맞았어요' : '던진 공이 너무 많아 하나가 머리에 떨어졌어요')
    }
    if (acts.outputs.out.length === 0) return bad('공을 들고만 있다가 크림 파이를 맞았어요')
    if (balls.some((b) => b.fate?.kind === 'drop' && b.fate.t <= fall)) return bad('공을 떨어뜨려서 크림 파이를 맞았어요')
    if (balls.some((b) => b.throws.length === 0 && !b.fate)) return bad('손에 남은 공을 던지지 않아 크림 파이를 맞았어요')
    return bad('던진 공이 모자라서 크림 파이를 맞았어요')
  }
  const good = (tick: number, text: string): Ending => ({ ok: true, tick, text })
  if (want === 0) {
    if (gull?.snatch != null) return good(gull.snatch, '갈매기가 공을 채 가서 두 손이 비었어요')
    if (acts.inputs.tap.length + acts.outputs.out.length === 0) return good(3, '공이 오지 않아 손도 가만히 있었어요')
    return good(acts.end, '세는 동안에는 공을 한 번도 던지지 않았어요')
  }
  const steady = laps.every((n) => n === goal) && balls.every((b) => (
    (b.throws.length === 0 || b.throws[0] < acts.settle + LAP) && !(b.fate && b.fate.t >= acts.settle)
  ))
  return good(acts.end, steady
    ? `공 ${goal}개를 쉬지 않고 세 바퀴 돌렸어요`
    : `박자는 흐트러졌지만 세 바퀴 동안 모두 ${sum}번 던졌어요`)
}

/** 이 틱에 돌고 있는 공의 수 */
export const flying = (plan: Plan, tick: number): number => plan.balls.filter((b) => (
  b.throws.length > 0 && b.throws[0] <= tick && (b.fate ? tick < b.fate.t : true)
)).length
