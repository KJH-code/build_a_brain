import type { Circuit, CircuitNode, InPort, NodeKind, Wire } from '../../core/types.ts'
import { CELL, type Curve, type Pt, center, pointOn, unit } from './geometry.ts'
import type { Playhead } from './playhead.ts'
import { type Recording, activeWires } from './recording.ts'
import { wireKey } from './wires.ts'

/*
 * 손맛의 계산. 시계도 화면도 모르는 순수 함수만 둔다.
 * 재생에 맞춘 것은 위상(0..1), 손에 답하는 것은 흐른 비율(0..1)을 받는다.
 */

const clamp01 = (v: number) => (v > 0 ? Math.min(1, v) : 0)

// ---------- 발화 ----------

/** 다음 틱에 발화할 뉴런이 부푼 정도. 신호가 반쯤 왔을 때부터 0에서 1로 커진다 */
export function swell(phase: number): number {
  const t = clamp01((clamp01(phase) - 0.35) / 0.65)
  return t * t
}

/** 발화가 가장 커지는 위상 */
const PEAK = 0.1
/** 막 발화한 순간의 크기. 부푼 몸에서 이어진다 */
const START = 0.42

/** 이번 틱에 발화한 뉴런이 터진 정도. 1까지 커졌다가 조금 움츠리고 0으로 돌아온다 */
export function burst(phase: number): number {
  const p = clamp01(phase)
  if (p < PEAK) return START + (1 - START) * Math.sin((p / PEAK) * (Math.PI / 2))
  const t = p - PEAK
  return Math.exp(-4.5 * t) * Math.cos(6 * t)
}

/** 빠를수록 작게 움직인다. 16배에서도 깜빡임으로 보이지 않는다 */
export const forceAt = (speed: number): number => (speed > 2 ? Math.sqrt(2 / speed) : 1)

/** 몸통의 자세. dot 은 켜진 점이 몸통보다 더 커지는 배율이다 */
export interface Pose { x: number; sx: number; sy: number; dot: number }

/** 노드가 지금 어떤 자세인가. fired 는 이번 틱에, next 는 다음 틱에 발화하는가 */
export function poseOf(kind: NodeKind, fired: boolean, next: boolean, phase: number, force = 1): Pose {
  const b = fired ? burst(phase) * force : 0
  const w = next ? swell(phase) * force : 0
  const dot = 1 + 0.45 * Math.max(0, b)
  switch (kind) {
    // 근육은 늘어났다가 짧고 굵게 수축한다
    case 'output': return { x: 0, sx: 1 - 0.07 * w + 0.42 * b, sy: 1 + 0.08 * w - 0.3 * b, dot: 1 }
    // 감각기는 뒤로 움츠렸다가 앞으로 튄다
    case 'input': return { x: 7 * b - 3 * w, sx: 1 - 0.06 * w + 0.22 * b, sy: 1 + 0.06 * w + 0.22 * b, dot }
    case 'delay':
    case 'memory': {
      const k = 1 + 0.03 * w + 0.07 * b
      return { x: 0, sx: k, sy: k, dot: 1 }
    }
    default: {
      const k = 1 + 0.15 * w + 0.36 * b
      return { x: 0, sx: k, sy: k, dot }
    }
  }
}

/** 고리가 퍼지는 동안의 위상 */
const RING_END = 0.6

/** 발화할 때 퍼지는 고리. reach 는 몸통에서 얼마나 멀어졌는가(0..1), 다 퍼졌으면 null */
export function ringAt(phase: number): { reach: number; fade: number } | null {
  const t = clamp01(phase) / RING_END
  if (t >= 1) return null
  return { reach: 1 - (1 - t) ** 2.4, fade: 1 - t }
}

/** 이 틱에 노드가 발화했는가. 출력은 신호를 받았는가. 기록에 없는 틱이면 아니다 */
export function firesAt(rec: Recording, node: CircuitNode, t: number): boolean {
  const map = rec.map.get(node.id)
  if (!map || t < rec.first || t > rec.last) return false
  const frame = rec.frame(t)
  const at = (id: number | undefined) => (id === undefined ? -1 : rec.slot.get(id) ?? -1)
  if (node.kind === 'output') return frame.recv[at(map.all[0])] > 0
  return Object.values(map.out).some((id) => frame.fired[at(id)] === true)
}

/** 억제가 흥분을 지운 자리. 여럿이 드나드는 부품은 단자마다 따로다 */
export interface Hush { node: CircuitNode; port: InPort }

/**
 * 이 틱에 억제가 흥분을 지워 발화하지 못한 자리들.
 * 지울 것이 없던 억제와, 지우고도 남아 발화한 것은 넣지 않는다.
 */
export function hushedAt(rec: Recording, circuit: Circuit, t: number): Hush[] {
  if (t < 0 || t < rec.first || t > rec.last) return []
  const before = rec.frame(t - 1)
  const now = rec.frame(t)
  const nodes = new Map(circuit.nodes.map((n) => [n.id, n]))
  const seen = new Map<number, { hush: Hush; go: boolean; stop: boolean }>()
  for (const i of activeWires(rec, circuit, t - 1)) {
    const { dst, dstPort, w } = circuit.wires[i]
    const prim = rec.map.get(dst)?.in[dstPort]
    const slot = prim === undefined ? undefined : rec.slot.get(prim)
    const node = nodes.get(dst)
    if (slot === undefined || !node) continue
    const at = seen.get(slot) ?? { hush: { node, port: dstPort }, go: before.pot[slot] > 0, stop: false }
    if (w === 1) at.go = true
    else at.stop = true
    seen.set(slot, at)
  }
  return [...seen].filter(([slot, { go, stop }]) => go && stop && !now.fired[slot] && now.recv[slot] <= 0).map(([, { hush }]) => hush)
}

/** 억제에 눌린 흥분이 조여드는 정도. size 는 1에서 0으로 작아지고, 다 꺼졌으면 null */
export function pinchAt(phase: number): { size: number; fade: number } | null {
  const t = clamp01(phase) / 0.62
  if (t >= 1) return null
  return { size: 1 - t * t * (3 - 2 * t), fade: Math.min(1, (1 - t) * 2.5) }
}

/** 억제를 받은 몸통이 움츠린 정도. 금방 0으로 돌아온다 */
export function flinch(phase: number): number {
  const p = clamp01(phase) / 0.62
  return p >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(p))
}

// ---------- 스파이크 ----------

/** 신호가 선을 얼마나 지났는가. 천천히 떠나 빨라지며 닿는다 */
export const travel = (phase: number): number => clamp01(phase) ** 1.2

/** 신호가 지나가는 자리가 솟는 높이. gap 은 신호에서 떨어진 거리, reach 는 선의 길이다 */
export function ripple(gap: number, at: number, reach: number): number {
  const high = Math.min(5.5, reach * 0.05) * Math.sin(Math.PI * clamp01(at))
  return high * Math.exp(-((gap / 20) ** 2)) * Math.cos(gap / 13)
}

// ---------- 선 ----------

/** 이은 뒤 선이 도착점까지 그어지는 데 드는 비율. 나머지 동안 떤다 */
const DRAWN = 0.4

/** 새 선이 그어진 정도 */
export const drawnAt = (t: number): number => 1 - (1 - clamp01(clamp01(t) / DRAWN)) ** 2

/** 튕긴 줄이 가운데에서 휜 정도(-1..1). 두 번 떨다 멈춘다 */
export function twangAt(t: number): number {
  const p = clamp01(t)
  return Math.sin(p * Math.PI * 4) * (1 - p) ** 1.6
}

/** 새 선의 떨림. 다 그어진 뒤에 시작한다 */
export const settleAt = (t: number): number => twangAt((clamp01(t) - DRAWN) / (1 - DRAWN))

/** 선을 따라 고르게 찍은 점과 왼쪽 방향, 출발점에서의 거리 */
export interface Rail { points: Pt[]; sides: Pt[]; along: number[]; length: number }

export function railOf(curve: Curve): Rail {
  const span = Math.hypot(curve.p3.x - curve.p0.x, curve.p3.y - curve.p0.y)
  const n = Math.min(48, Math.max(12, Math.ceil(span / 8)))
  const points = Array.from({ length: n + 1 }, (_, i) => pointOn(curve, i / n))
  const sides = points.map((_, i) => {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(n, i + 1)]
    const u = unit({ x: b.x - a.x, y: b.y - a.y })
    return { x: u.y, y: -u.x }
  })
  const along = [0]
  for (let i = 1; i <= n; i++) {
    along.push(along[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  }
  return { points, sides, along, length: along[n] }
}

/** 곡선의 매개변수 t(0..1) 자리: 점, 왼쪽 방향, 출발점에서의 거리 */
export function railAt(rail: Rail, t: number): { at: Pt; side: Pt; along: number } {
  const last = rail.points.length - 1
  const f = clamp01(t) * last
  const i = Math.min(last - 1, Math.floor(f))
  const k = f - i
  const mix = (a: Pt, b: Pt) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
  return {
    at: mix(rail.points[i], rail.points[i + 1]),
    side: mix(rail.sides[i], rail.sides[i + 1]),
    along: rail.along[i] + (rail.along[i + 1] - rail.along[i]) * k,
  }
}

// ---------- 고친 것 ----------

export interface Change {
  /** 생긴 노드와 사라진 노드의 번호 */
  born: number[]
  gone: number[]
  /** 새로 이은 선, 지운 선, 흥분과 억제를 바꾼 선의 이름 */
  linked: string[]
  cut: string[]
  flipped: string[]
}

/** 두 회로의 차이. 옮긴 것은 넣지 않는다 */
export function changeOf(before: Circuit, after: Circuit): Change {
  const ids = (c: Circuit) => new Set(c.nodes.map((n) => n.id))
  const wires = (c: Circuit) => new Map<string, Wire>(c.wires.map((w) => [wireKey(w), w]))
  const [oldIds, newIds, oldWires, newWires] = [ids(before), ids(after), wires(before), wires(after)]
  return {
    born: [...newIds].filter((id) => !oldIds.has(id)),
    gone: [...oldIds].filter((id) => !newIds.has(id)),
    linked: [...newWires.keys()].filter((key) => !oldWires.has(key)),
    cut: [...oldWires.keys()].filter((key) => !newWires.has(key)),
    flipped: [...newWires].filter(([key, w]) => oldWires.has(key) && oldWires.get(key)!.w !== w.w).map(([key]) => key),
  }
}

/** 고친 것에 어울리는 소리 하나. 한꺼번에 여럿이 바뀌어도 하나만 낸다 */
export function changeSound({ born, gone, linked, cut, flipped }: Change): 'place' | 'link' | 'erase' | null {
  if (born.length > 0) return 'place'
  if (gone.length > 0) return 'erase'
  if (linked.length > 0 || flipped.length > 0) return 'link'
  return cut.length > 0 ? 'erase' : null
}

// ---------- 음높이 ----------

/** 가장 높은 음. 오음계로 두 옥타브 남짓이다 */
export const TOP_STEP = 11

/** 판에서의 자리로 음높이를 정한다. 왼쪽 아래가 가장 낮고 오른쪽 위가 가장 높다 */
export function stepOf(node: Pick<CircuitNode, 'kind' | 'gx' | 'gy'>, cols: number, rows: number): number {
  const c = center(node)
  const ratio = (v: number, cells: number) => (cells > 1 ? clamp01((v / CELL - 0.5) / (cells - 1)) : 0.5)
  return Math.round(((ratio(c.x, cols) + 1 - ratio(c.y, rows)) / 2) * TOP_STEP)
}

/** 한 틱에 겹쳐 내는 소리의 수 */
const CHORD = 3

/**
 * 이 틱에 낼 음높이들. 입력과 뉴런이 발화한 자리마다 하나다. 출력의 소리는 장면이 낸다.
 * 셋이 넘으면 가장 낮은 것, 가운데, 가장 높은 것만 남기고, 4배속보다 빠르면 가장 높은 것만 낸다.
 */
export function notesAt(
  rec: Recording, circuit: Circuit, cols: number, rows: number,
  { tick, rate, cause }: Pick<Playhead, 'tick' | 'rate' | 'cause'>,
): number[] {
  if (cause === 'seek' || tick < 0) return []
  const heard = circuit.nodes.filter((n) => n.kind !== 'output' && firesAt(rec, n, tick))
  const steps = [...new Set(heard.map((n) => stepOf(n, cols, rows)))].sort((a, b) => a - b)
  if (rate > 4) return steps.slice(-1)
  if (steps.length <= CHORD) return steps
  return [steps[0], steps[Math.floor(steps.length / 2)], steps[steps.length - 1]]
}
