import type { Circuit, CircuitNode, InPort, OutPort, Wire } from '../../core/types.ts'
import {
  CELL, type Curve, type Pt, R, add, bodyDistance, center, curvePath, dist, flippedDelays, pointOn, portAt,
  scaled, segmentDistance, sub, unit,
} from './geometry.ts'

export interface WireShape {
  curve: Curve
  path: string
  /** 판정과 회피 계산에 쓰는 표본점 */
  samples: Pt[]
  /** 끝 모양의 방향 (도) */
  angle: number
}

/** 선 하나를 가리키는 이름. 번호와 달리 다른 선이 지워져도 변하지 않는다. */
export const wireKey = (w: Wire): string => `${w.src}.${w.srcPort}>${w.dst}.${w.dstPort}`

/** 선이 다른 노드와 이만큼은 떨어져 지나간다 */
const CLEAR = 5
const BENDS = [0, 30, -30, 50, -50, 74, -74]
/** 반대 방향 선이 있으면 둘 다 자기 왼쪽으로만 휘어서 갈라진다 */
const PAIRED_BENDS = [17, 32, 50, 74]
/** 단자가 등진 쪽으로 가는 선이 몸통을 돌아가는 높이 [떠날 때, 닿을 때]. 음수가 위쪽이다 */
const DETOURS = [90, 130, 180, 240].flatMap((k) => [[-k, -k], [k, k], [k, -k], [-k, k]] as const)

/** 몸통 테두리까지의 거리. 근육은 세로로 길다 */
function rim(n: CircuitNode, u: Pt): number {
  if (n.kind === 'memory') return 7
  if (n.kind === 'delay') return 3
  const rx = n.kind === 'output' ? 16 : R
  const ry = n.kind === 'output' ? 26 : R
  return 1 / Math.hypot(u.x / rx, u.y / ry)
}

interface End {
  node: CircuitNode
  at: Pt
  /** 단자가 바라보는 가로 방향. 0 이면 어느 쪽으로든 나간다 */
  face: number
}

function endOf(node: CircuitNode, port: InPort | OutPort, flipped: boolean): End {
  const at = portAt(node, port, flipped)
  const face = node.kind === 'memory' || node.kind === 'delay' ? Math.sign(at.x - center(node).x) : 0
  return { node, at, face }
}

function control(from: End, toward: Pt, side: Pt): Pt {
  const gap = sub(toward, from.at)
  if (from.face === 0) return add(add(from.at, scaled(gap, 1 / 3)), side)
  const reach = Math.min(70, Math.max(21, gap.x * from.face * 0.4))
  return add(add(from.at, { x: from.face * reach, y: 0 }), side)
}

/** 화살촉 자리를 남기고 양 끝을 테두리까지 자른다 */
function trim(a: End, b: End, p1: Pt, p2: Pt, weight: Wire['w']): Curve {
  const out = unit(sub(p1, a.at))
  const back = unit(sub(p2, b.at))
  return {
    p0: add(a.at, scaled(out, rim(a.node, out) + 1)),
    p1,
    p2,
    p3: add(b.at, scaled(back, rim(b.node, back) + (weight === 1 ? 12 : 5))),
  }
}

function between(a: End, b: End, bend: number, weight: Wire['w']): Curve {
  const dir = unit(sub(b.at, a.at))
  const side = scaled({ x: dir.y, y: -dir.x }, bend / 0.75)
  const curve = trim(a, b, control(a, b.at, side), control(b, a.at, side), weight)
  // 이웃한 칸은 틈이 좁다. 자른 뒤의 길이로 조절점을 다시 잡아야 끝이 거꾸로 향하지 않는다
  const third = dist(curve.p0, curve.p3) / 3
  if (a.face === 0) curve.p1 = add(curve.p0, scaled(unit(sub(curve.p1, a.at)), third))
  if (b.face === 0) curve.p2 = add(curve.p3, scaled(unit(sub(curve.p2, b.at)), third))
  return curve
}

function detour(a: End, b: End, [leave, arrive]: readonly [number, number], weight: Wire['w']): Curve {
  const lift = (e: End, rise: number) => add(e.at, { x: e.face * 140, y: rise })
  return trim(a, b, lift(a, leave), lift(b, arrive), weight)
}

/** 자기 고리는 위쪽에 그린다. 기억은 나가는 단자가 있는 쪽으로 돌아 나간다. */
function loop(a: End, b: End, weight: Wire['w']): Curve {
  const c = center(a.node)
  if (a.node.kind === 'memory') {
    const s = Math.sign(a.at.y - c.y)
    const same = Math.sign(b.at.y - c.y) === s
    return trim(a, b, add(c, { x: 140, y: s * 114 }), add(c, { x: same ? -140 : -200, y: s * 124 }), weight)
  }
  if (a.node.kind === 'delay') {
    return trim(a, b, add(a.at, { x: a.face * 30, y: -58 }), add(b.at, { x: b.face * 30, y: -58 }), weight)
  }
  return trim(a, b, add(c, { x: 34, y: -62 }), add(c, { x: -34, y: -62 }), weight)
}

function sample(curve: Curve): Pt[] {
  const n = Math.min(72, Math.max(16, Math.ceil(dist(curve.p0, curve.p3) / 16)))
  return Array.from({ length: n + 1 }, (_, i) => pointOn(curve, i / n))
}

function shapeOf(curve: Curve, samples = sample(curve)): WireShape {
  const d = sub(curve.p3, curve.p2)
  return { curve, path: curvePath(curve), samples, angle: (Math.atan2(d.y, d.x) * 180) / Math.PI }
}

function candidates(a: End, b: End, paired: boolean, weight: Wire['w']): (() => Curve)[] {
  const bends = (paired ? PAIRED_BENDS : BENDS).map((k) => () => between(a, b, k, weight))
  if (a.face === 0 && b.face === 0) return bends
  return [...bends, ...DETOURS.map((k) => () => detour(a, b, k, weight))]
}

/** 가장 적은 노드를 건드리는 첫 후보를 고른다. 이어진 블록 자신의 몸통도 지나지 않으려 한다. */
function route(c: Circuit, a: End, b: End, paired: boolean, weight: Wire['w']): WireShape {
  const blockers = c.nodes.filter((n) => (
    n !== a.node && n !== b.node && segmentDistance(center(n), a.at, b.at) < CELL * 4
  ))
  const ends = [a, b].filter((e) => e.face !== 0).map((e) => e.node)
  const awayFromPorts = (p: Pt) => dist(p, a.at) > 16 && dist(p, b.at) > 16
  let best: WireShape | null = null
  let fewest = Infinity
  for (const make of candidates(a, b, paired, weight)) {
    const curve = make()
    const samples = sample(curve)
    const hits = blockers.filter((n) => samples.some((p) => bodyDistance(n, p) < CLEAR)).length
      + ends.filter((n) => samples.some((p) => bodyDistance(n, p) < 3 && awayFromPorts(p))).length
    if (hits >= fewest) continue
    fewest = hits
    best = shapeOf(curve, samples)
    if (hits === 0) break
  }
  return best!
}

/** 모든 선의 모양. 같은 회로면 언제나 같은 결과다. */
export function routeWires(c: Circuit): WireShape[] {
  const nodes = new Map(c.nodes.map((n) => [n.id, n]))
  const flipped = flippedDelays(c)
  const links = new Set(c.wires.map((w) => `${w.src}>${w.dst}`))
  return c.wires.map((w) => {
    const from = nodes.get(w.src)!
    const to = nodes.get(w.dst)!
    const a = endOf(from, w.srcPort, flipped.has(from.id))
    const b = endOf(to, w.dstPort, flipped.has(to.id))
    if (from === to) return shapeOf(loop(a, b, w.w))
    return route(c, a, b, links.has(`${w.dst}>${w.src}`), w.w)
  })
}

/** 끄는 동안 보이는 선. 끝이 아직 노드에 닿지 않았을 수 있다. */
export function previewCurve(
  c: Circuit, src: number, srcPort: OutPort, to: Pt, target: { id: number; port: InPort } | null,
): Curve | null {
  const from = c.nodes.find((n) => n.id === src)
  if (!from) return null
  const flipped = flippedDelays(c)
  const a = endOf(from, srcPort, flipped.has(src))
  const node = target && c.nodes.find((n) => n.id === target.id)
  if (node) {
    const b = endOf(node, target.port, flipped.has(node.id))
    return node === from ? loop(a, b, 1) : route(c, a, b, false, 1).curve
  }
  const out = unit(sub(to, a.at))
  const start = add(a.at, scaled(out, rim(from, out) + 1))
  const way = sub(to, start)
  return { p0: start, p1: add(start, scaled(way, 1 / 3)), p2: add(start, scaled(way, 2 / 3)), p3: to }
}
