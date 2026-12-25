import { type Acts, type Ending, counted, total } from '../acts.ts'
import { clamp, lerp, over, smooth } from '../motion.ts'

/** 한 틱의 자세로 옮겨 가는 데 걸리는 틱. 멈춘 위상(0.5)보다 짧다 */
const SHIFT = 0.42
/** 쉬지 않은 두 근육이 맞서는 동안 */
const FIGHT = 3

/** 한 틱 동안 몸이 머무는 자세 */
interface Stance {
  /** 손목 */
  wristX: number
  wristY: number
  /** 손을 세운 정도. 1 이면 밀고, 0 이면 늘어뜨린다 */
  palm: number
  /** 펴는 근육과 굽히는 근육이 부푼 정도 */
  extend: number
  flex: number
  /** 두 근육이 맞서 떠는 정도 */
  shake: number
  /** 강아지가 손에 닿은 곳 */
  dogX: number
  dogY: number
  dogTurn: number
  /** 혀가 나온 정도 */
  tongue: number
  /** 세게 밀려 눌린 정도 */
  squash: number
  /** 사람의 고개가 뒤로 밀린 정도 */
  back: number
  /** 웃음. 음수면 이를 악문다 */
  smile: number
  /** 한쪽 눈을 감은 정도 */
  wink: number
  /** 뺨에 남은 침 */
  wet: number
}

export interface DogPose extends Stance {
  /** 몸으로 미는 숨 */
  push: number
  ear: number
  wag: number
  /** 굽힘 신호가 올 때 낑낑거리는 선 */
  whine: number
  /** 떨릴 때의 짧은 흔들림 */
  jitter: number
  run: number
}

interface Facts {
  counts: Map<number, number>
  /** 굽힘 신호가 굽히는 근육에 닿는 틱. 없으면 null */
  bend: number | null
  /** 굽힘 신호 뒤에 처음 쉰 틱 */
  rest: number | null
  finish: Ending
  /** 처음 뺨을 핥은 틱 */
  licked: number
  /** 강아지에게 밀려 버린 틱 */
  lost: number
}

const cache = new WeakMap<Acts, Facts>()

function factsOf(acts: Acts): Facts {
  const known = cache.get(acts)
  if (known) return known
  const counts = new Map(acts.outputs.extend.map(({ t, n }) => [t, n]))
  const bend = acts.inputs.flex.length > 0 ? acts.inputs.flex[0] + 1 : null
  const gaps: number[] = []
  for (let t = acts.settle; t <= acts.end; t++) if (!counts.has(t)) gaps.push(t)
  const rest = bend === null ? null : gaps.find((t) => t >= bend) ?? null
  const finish = judge(acts, counts, gaps, bend, rest)
  const short = !finish.ok && total(counted(acts, 'extend')) < acts.want.extend
  const facts = { counts, bend, rest, finish, licked: gaps[0] ?? Infinity, lost: short ? finish.fall! : Infinity }
  cache.set(acts, facts)
  return facts
}

function judge(acts: Acts, counts: Map<number, number>, gaps: number[], bend: number | null, rest: number | null): Ending {
  const hits = counted(acts, 'extend')
  const sum = total(hits)
  const want = acts.want.extend
  const later = (fall: number, wait: number) => ({ ok: false, fall, tick: Math.min(acts.end, fall + wait) })
  if (sum === want) {
    const even = hits.every(({ n }) => n === 1)
    let text = `고르지는 않았지만 모두 ${want}번 밀어 강아지를 막아 냈어요`
    if (even && bend === null) text = '강아지를 끝까지 막아 냈어요'
    if (even && bend !== null) text = rest === null ? '굽힘 신호보다 먼저 한 틱을 쉬고 다시 막았어요' : '한 틱 쉬어 뺨을 한 번 내주고 다시 막았어요'
    return { ok: true, tick: acts.end, text }
  }
  if (sum > want) {
    const heavy = hits.find(({ n }) => n > 1)
    if (heavy) return { ...later(heavy.t, 2), text: `${heavy.t}틱에 신호가 겹쳐 강아지를 너무 세게 밀었어요` }
    // 겹친 틱이 없는데 넘쳤다면 굽힘 신호가 왔는데 쉬지 않은 것이다
    return { ...later(bend!, FIGHT), text: '펴는 근육이 쉬지 않아 두 근육이 맞서 팔이 부들부들 떨렸어요' }
  }
  // 굽힘 신호 뒤에 쉰 한 틱은 괜찮다. 그 밖에 처음 쉰 틱에서 밀린다
  const fall = gaps.find((t) => t !== rest) ?? gaps[0]
  if (counts.size === 0) return { ...later(fall, FIGHT), text: '펴는 근육이 신호를 받지 못해 팔이 처지고 강아지가 덮쳤어요' }
  const last = Math.max(...counts.keys())
  const text = last < fall ? `${last}틱 뒤로 신호가 끊겨 팔이 처졌어요`
    : bend === null || fall < bend ? `${fall}틱에 신호를 걸러 강아지에게 밀렸어요`
      : '한 틱만 쉬어야 하는데 더 쉬어 강아지에게 밀렸어요'
  return { ...later(fall, 2), text }
}

export const ending = (acts: Acts): Ending => factsOf(acts).finish

/** 팔을 뻗어 버티는 손목. 그림도 여기에 맞춘다 */
const HOLD = { x: 186, y: 88 }

function stanceAt(acts: Acts, facts: Facts, t: number): Stance {
  const { counts, bend, rest, licked, lost } = facts
  const n = counts.get(t) ?? 0
  const pressed = t >= acts.settle
  const mauled = t >= lost
  // 굽히는 근육은 몸이 한 틱 쉴 때까지 당긴다. 쉬지 않으면 몇 틱 버티다 놓는다
  const pull = bend !== null && t >= bend && t <= (rest === null ? bend + FIGHT : Math.min(rest, bend + FIGHT)) ? 1 : 0
  const wet = t >= licked ? 1 : 0
  if (mauled) {
    return {
      wristX: 168, wristY: 143, palm: 0, extend: n > 0 ? 0.35 : 0, flex: 0, shake: 0,
      dogX: 124, dogY: 88, dogTurn: -5, tongue: 1, squash: 0, back: 1, smile: 0.4, wink: 1, wet,
    }
  }
  if (n === 0 && !pressed) {
    return {
      wristX: 168, wristY: 143, palm: 0, extend: 0, flex: 0, shake: 0,
      dogX: HOLD.x + 9, dogY: HOLD.y, dogTurn: 0, tongue: 0.12, squash: 0, back: 0, smile: 0.3, wink: 0, wet,
    }
  }
  if (n === 0) {
    return {
      wristX: 143, wristY: 84, palm: 1, extend: 0, flex: 1, shake: 0,
      dogX: 152, dogY: 84, dogTurn: -5, tongue: 1, squash: 0, back: 0.25, smile: 1, wink: 1, wet,
    }
  }
  const hard = Math.min(n - 1, 2)
  const far = hard > 0 ? 9 : 0
  return {
    wristX: HOLD.x + far - pull * 13, wristY: HOLD.y - (hard > 0 ? 3 : 0), palm: 1, extend: 1 + 0.25 * hard, flex: pull, shake: Math.max(pull, hard > 0 ? 0.45 : 0),
    dogX: HOLD.x + 9 + far - pull * 13, dogY: HOLD.y - (hard > 0 ? 3 : 0), dogTurn: hard > 0 ? 8 : 0, tongue: hard > 0 ? 0.2 : 0.3,
    squash: hard > 0 && pressed ? 1 : 0, back: 0, smile: pull || hard > 0 ? -1 : pressed ? 0 : 0.3, wink: pull, wet,
  }
}

export function pose(acts: Acts, time: number): DogPose {
  const facts = factsOf(acts)
  const t = Math.floor(time)
  const from = stanceAt(acts, facts, t - 1)
  const to = stanceAt(acts, facts, t)
  const k = over((time - t) / SHIFT)
  const mixed = Object.fromEntries(Object.entries(to).map(([key, v]) => [key, lerp(from[key as keyof Stance], v, k)])) as unknown as Stance
  // 강아지는 세기 시작하는 틱에 손에 닿는다
  const left = clamp((acts.settle - time) / (acts.settle + 1))
  const hop = Math.abs(Math.sin(left * Math.PI * 4))
  const pressed = time >= acts.settle ? 1 : 0
  const cry = facts.bend === null ? 0 : smooth((time - facts.bend + 1) / 0.3) * (1 - smooth((time - facts.bend + 0.1) / 0.5))
  return {
    ...mixed,
    push: pressed * Math.sin((time - acts.settle) * Math.PI * 2) * 1.6,
    ear: Math.sin(time * 5) * (left > 0 ? 1 : 0.35),
    wag: Math.sin(time * 7),
    whine: cry,
    jitter: Math.sin(time * 43) * clamp(mixed.shake),
    run: left,
    dogX: mixed.dogX + left * 290,
    dogY: mixed.dogY - hop * 12 * (left > 0 ? 1 : 0),
  }
}

export function say(acts: Acts, tick: number): string {
  const { counts, bend, finish, lost } = factsOf(acts)
  if (!finish.ok && tick >= finish.fall! && tick <= finish.tick) return finish.text
  const n = counts.get(tick) ?? 0
  if (tick < acts.settle) return n > 0 ? '팔을 뻗고 있어요. 강아지가 달려와요' : '팔이 늘어져 있어요. 강아지가 달려와요'
  if (tick >= lost) return '강아지가 뺨을 마구 핥아요'
  if (n === 0) return '펴는 근육이 쉬어 팔이 굽고 강아지가 뺨을 핥았어요'
  if (tick + 1 === bend) return '강아지가 낑낑거려 굽힘 신호가 왔어요'
  return n > 1 ? '팔이 강아지를 세게 밀었어요' : '팔을 펴서 강아지를 막고 있어요'
}
