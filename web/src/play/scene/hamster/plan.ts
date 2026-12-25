import { type Acts, counted, total } from '../acts.ts'
import type { Mark } from '../../logic/rows.ts'

/** 레벨마다 다른 점 */
export interface Kind {
  /** ask: 손이 하나씩 달라고 한다. 나머지는 시작이 오면 접시에 놓는다 */
  play: 'ask' | 'once' | 'halves' | 'again' | 'minus' | 'times'
}

/** 접시에 놓이는 자리 */
export interface Slot { x: number; y: number }
export interface Tray extends Slot { w: number }

/** 4-6 에서 손을 한 번 내민 일 */
export interface Ask {
  t: number
  /** 다음에 손을 내미는 틱 */
  next: number
  /** 볼에 씨앗이 있었는가 */
  full: boolean
  answers: { t: number; seed: boolean }[]
}

interface Change { t: number; from: number; to: number }

/** acts 하나를 한 번만 셈해 둔 것. 프레임마다 틱을 다시 훑지 않는다 */
export interface Plan {
  a: number
  b: number
  /** 시작이 온 틱. 4-6 은 손을 내민 틱 */
  gos: number[]
  want: number
  /** 센 것의 합 */
  sum: number
  /** 볼로 들어가는 때. 다시 담는 것도 들어 있다 */
  bites: { t: number }[]
  /** 뱉은 씨앗을 하나씩. slot 이 -1 이면 접시 밖이다 */
  spits: { t: number; slot: number }[]
  /** 접시 밖에 떨어진 씨앗의 때 */
  spills: { t: number }[]
  /** 빈 볼을 보여준 때 */
  empties: { t: number }[]
  /** 볼에 든 수가 바뀌는 때 */
  stock: Change[]
  /** 아기 새가 받아먹는 때 */
  feeds: number[]
  asks: Ask[]
  /** 그림의 크기, 접시, 자리 */
  size: number
  trays: Tray[]
  slots: Slot[]
  /** 접시마다 놓이는 때. 시작보다 먼저 뱉으면 접시를 먼저 끌어다 놓는다 */
  opens: number[]
}

/** time 까지 온 것의 수. 때의 순서로 놓여 있어야 한다 */
export function until(list: readonly { t: number }[], time: number): number {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].t <= time) lo = mid + 1
    else hi = mid
  }
  return lo
}

const singles = (marks: readonly Mark[]): number[] => marks.flatMap(({ t, n }) => Array.from({ length: n }, () => t))

/** 씨앗 한 칸의 폭과 접시 한 줄의 높이 */
const CELL = 27
const ROW = 31
const MIDDLE = 236

function lay(kind: Kind, rows: number, cols: number): Pick<Plan, 'size' | 'trays' | 'slots'> {
  const wide = Math.max(2, cols) * CELL + 12
  const size = Math.min(1.35, 146 / wide, 128 / (Math.max(1, rows) * ROW), kind.play === 'ask' ? 1 : 9)
  const base = kind.play === 'ask' ? 145 : 146
  const trays = Array.from({ length: rows }, (_, i) => ({
    x: MIDDLE,
    // 여러 번 꺼낼 때는 온 차례대로 상에서부터 쌓는다
    y: base - ((kind.play === 'again' ? i : rows - i - 1) + 0.5) * ROW * size,
    w: wide * size,
  }))
  const slots = trays.flatMap(({ x, y }) => Array.from({ length: cols }, (_, k) => {
    const at = x + (k - (cols - 1) / 2) * CELL * size
    return kind.play === 'halves' ? [{ x: at - 2 * size, y }, { x: at + 2 * size, y }] : [{ x: at, y }]
  }).flat())
  return { size, trays, slots }
}

/** 손을 내밀 때마다 볼이 비어 있었는지, 다음에 내밀기 전까지 무엇이라고 답했는지 */
function asksOf(acts: Acts, takes: number[]): Ask[] {
  const answers = [
    ...singles(counted(acts, 'taken')).map((t) => ({ t, seed: true })),
    ...singles(counted(acts, 'empty')).map((t) => ({ t, seed: false })),
  ].sort((p, q) => p.t - q.t)
  let left = 0
  let seen = 0
  return takes.map((t, i) => {
    left += acts.inputs.tap.filter((at) => at < t).length - seen
    seen = acts.inputs.tap.filter((at) => at < t).length
    const next = takes[i + 1] ?? Infinity
    const full = left > 0
    if (full) left -= 1
    return { t, next, full, answers: answers.filter((x) => x.t >= t && x.t < next) }
  })
}

function build(kind: Kind, acts: Acts): Plan {
  const ask = kind.play === 'ask'
  const out = ask ? 'taken' : 'out'
  const taps = acts.inputs[ask ? 'tap' : 'a']
  const gos = acts.inputs[ask ? 'take' : 'go']
  const b = acts.inputs.b?.length ?? 0
  const a = taps.length
  const want = acts.want[out]
  const sum = total(counted(acts, out))
  const asks = ask ? asksOf(acts, gos) : []

  const rows = gos.length === 0 ? (kind.play === 'times' ? b : 0)
    : kind.play === 'again' ? gos.length : kind.play === 'times' ? b : 1
  const cols = ask ? gos.length : kind.play === 'minus' ? want : a
  const table = lay(kind, rows, cols)
  // 손이 하나씩 달라고 하는 레벨은 씨앗을 받아야 하는 칸만 씨앗의 자리다
  const spots = ask ? asks.flatMap(({ full }, i) => (full ? [i] : [])) : table.slots.map((_, i) => i)

  let k = 0
  const spits = singles(acts.outputs[out]).map((t) => {
    // 세기 전에 나온 것은 자리를 채우지 않는다
    const slot = t >= acts.settle && k < want ? spots[k] ?? -1 : -1
    if (t >= acts.settle) k += 1
    return { t, slot }
  })

  // 남긴 수만큼만 새가 먹었다. 빼지 않고 다 놓았거나, 놓아야 하는데 하나도 놓지 않았으면 새는 굶는다
  const eaten = kind.play === 'minus' && gos.length > 0 && (sum > 0 || want === 0) ? Math.max(0, Math.min(a, b, a - sum)) : 0
  const after = spits.find(({ t }) => t > gos[0])
  const pace = after ? Math.min(5, Math.max(0.5, (after.t - gos[0] - 1) / Math.max(1, eaten))) : 0.55
  const feeds = Array.from({ length: eaten }, (_, i) => gos[0] + 0.5 + i * pace)

  const moves = [...taps.map((t) => ({ t: t + 0.15, by: 1 })), ...feeds.map((t) => ({ t, by: -1 }))]
  const bites = taps.map((t) => ({ t }))
  const refills = kind.play === 'again' || kind.play === 'times'
  let gone = 0
  spits.forEach(({ t }, i) => {
    if (kind.play !== 'halves' || i % 2 === 0) moves.push({ t, by: -1 })
    gone += 1
    const next = spits[i + 1]
    if (!refills || !next || a === 0 || gone < a) return
    // 뒤에 또 꺼냈다면 그 사이에 다시 담은 것이다. 더 꺼내지 않았으면 담았는지 알 수 없어 비워 둔다
    gone = 0
    const gap = next.t - t
    for (let j = 0; j < a; j++) {
      const at = t + Math.min(3, gap * 0.35) + j * Math.min(2, (gap * 0.5) / a)
      bites.push({ t: at })
      moves.push({ t: at + Math.min(0.15, gap * 0.1), by: 1 })
    }
  })
  let now = 0
  const stock: Change[] = []
  for (const { t, by } of moves.sort((p, q) => p.t - q.t)) {
    const to = Math.max(0, now + by)
    if (to !== now) stock.push({ t, from: now, to })
    now = to
  }
  const per = table.slots.length / Math.max(1, rows)
  const opens = table.trays.map((_, i) => {
    const seed = spits.find(({ slot }) => slot >= 0 && Math.floor(slot / per) === i)?.t ?? Infinity
    // 시작이 없는 곱셈의 접시는 쌓인 채로 있다
    return Math.min(gos[kind.play === 'again' ? i : 0] ?? Infinity, seed)
  })
  return {
    a, b, gos, want, sum, spits, feeds, asks, stock, opens, ...table,
    bites: bites.sort((p, q) => p.t - q.t),
    spills: spits.filter(({ slot }) => slot < 0),
    empties: singles(acts.outputs.empty ?? []).map((t) => ({ t })),
  }
}

/** 레벨 하나의 셈. 같은 acts 는 한 번만 셈한다 */
export function planner(kind: Kind): (acts: Acts) => Plan {
  const kept = new WeakMap<Acts, Plan>()
  return (acts) => {
    let plan = kept.get(acts)
    if (!plan) kept.set(acts, plan = build(kind, acts))
    return plan
  }
}
