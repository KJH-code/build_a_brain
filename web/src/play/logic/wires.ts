import { footprint } from '../../core/circuit.ts'
import type { Circuit, CircuitNode, InPort, OutPort, Wire } from '../../core/types.ts'
import {
  AXON, CELL, MEMORY_HALF, type Curve, type Pt, R, add, center, curvePath, dist, flippedDelays, pointOn, portAt,
  scaled, segmentDistance, sub, unit,
} from './geometry.ts'

export interface WireShape {
  curve: Curve
  path: string
  /** 판정과 확인에 쓰는 곡선 위의 점 */
  readonly samples: Pt[]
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

const sampleCount = (curve: Curve) => Math.min(72, Math.max(16, Math.ceil(dist(curve.p0, curve.p3) / 16)))

function sample(curve: Curve): Pt[] {
  const n = sampleCount(curve)
  return Array.from({ length: n + 1 }, (_, i) => pointOn(curve, i / n))
}

function shapeOf(curve: Curve): WireShape {
  const d = sub(curve.p3, curve.p2)
  let samples: Pt[] | null = null
  return {
    curve,
    path: curvePath(curve),
    // 누른 자리를 찾을 때만 쓴다. 선이 많으면 미리 만드는 값도 크다
    get samples() { return (samples ??= sample(curve)) },
    angle: (Math.atan2(d.y, d.x) * 180) / Math.PI,
  }
}

function candidates(a: End, b: End, paired: boolean, weight: Wire['w']): (() => Curve)[] {
  const bends = (paired ? PAIRED_BENDS : BENDS).map((k) => () => between(a, b, k, weight))
  if (a.face === 0 && b.face === 0) return bends
  return [...bends, ...DETOURS.map((k) => () => detour(a, b, k, weight))]
}

/**
 * 점에서 몸통까지가 gap 보다 가까운가. bodyDistance(n, p) < gap 과 같은 판정이다.
 * 편집할 때마다 수백만 번 불려서 제곱근과 객체 없이 센다.
 */
function near(n: CircuitNode, cx: number, cy: number, x: number, y: number, gap: number): boolean {
  let dx = Math.abs(x - cx)
  let dy = Math.abs(y - cy)
  let r = gap
  if (n.kind === 'memory') {
    dx = Math.max(0, dx - MEMORY_HALF)
    dy = Math.max(0, dy - MEMORY_HALF)
  } else if (n.kind === 'delay') {
    dx = Math.max(0, dx - AXON.half)
    r += AXON.thick
  } else r += R
  return dx * dx + dy * dy < r * r
}

/** 단자 둘레를 벗어난 점인가 */
const away = (port: Pt, x: number, y: number) => (x - port.x) ** 2 + (y - port.y) ** 2 > 16 ** 2

/** 칸마다 놓인 노드. 한 점 가까이의 노드를 회로 크기와 상관없이 바로 찾는다. */
class CellIndex {
  private readonly cols: number
  private readonly rows: number
  /** 칸 -> 노드 순번 + 1. 비었으면 0 */
  private readonly cells: Uint16Array
  private readonly nodes: readonly CircuitNode[]
  private readonly centers: readonly Pt[]
  /** 노드마다 마지막으로 살핀 곡선의 번호. 한 곡선에서 두 번 세지 않는다 */
  private readonly touched: Uint32Array
  private turn = 0

  constructor(nodes: readonly CircuitNode[]) {
    this.nodes = nodes
    this.centers = nodes.map(center)
    this.touched = new Uint32Array(nodes.length)
    this.cols = nodes.reduce((max, n) => Math.max(max, n.gx + 2), 0)
    this.rows = nodes.reduce((max, n) => Math.max(max, n.gy + 2), 0)
    this.cells = new Uint16Array(this.cols * this.rows)
    nodes.forEach((n, i) => {
      const { w, h } = footprint(n.kind)
      for (let y = n.gy; y < n.gy + h; y++) {
        for (let x = n.gx; x < n.gx + w; x++) this.cells[y * this.cols + x] = i + 1
      }
    })
  }

  /** 그 칸의 노드가 점 가까이 있고 아직 세지 않았으면 1 */
  private touch(gx: number, gy: number, x: number, y: number, a: End, b: End): number {
    if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) return 0
    const i = this.cells[gy * this.cols + gx] - 1
    if (i < 0 || this.touched[i] === this.turn) return 0
    const node = this.nodes[i]
    const at = this.centers[i]
    if (node === a.node || node === b.node || !near(node, at.x, at.y, x, y, CLEAR)) return 0
    this.touched[i] = this.turn
    return segmentDistance(at, a.at, b.at) < CELL * 4 ? 1 : 0
  }

  /**
   * 곡선이 건드리는 노드 수. limit 에 닿으면 더 세지 않는다.
   * 지연선만 옆 칸으로 조금 넘치고 나머지 몸통은 CLEAR 를 더해도 제 칸 안에 있다.
   * 그래서 점이 놓인 칸과, 칸의 옆 가장자리일 때 그 옆 칸만 보면 빠짐없이 센다.
   */
  hits(a: End, b: End, { p0, p1, p2, p3 }: Curve, count: number, limit: number): number {
    this.turn++
    let hits = 0
    let hitA = a.face === 0
    let hitB = b.face === 0
    const ca = center(a.node)
    const cb = center(b.node)
    // pointOn 과 같은 곡선을 t 의 차수대로 묶은 계수
    const x1 = 3 * (p1.x - p0.x)
    const y1 = 3 * (p1.y - p0.y)
    const x2 = 3 * (p2.x - 2 * p1.x + p0.x)
    const y2 = 3 * (p2.y - 2 * p1.y + p0.y)
    const x3 = p3.x - p0.x - 3 * (p2.x - p1.x)
    const y3 = p3.y - p0.y - 3 * (p2.y - p1.y)
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const x = ((x3 * t + x2) * t + x1) * t + p0.x
      const y = ((y3 * t + y2) * t + y1) * t + p0.y
      const gx = Math.floor(x / CELL)
      const gy = Math.floor(y / CELL)
      hits += this.touch(gx, gy, x, y, a, b)
      const inset = x - gx * CELL
      if (inset < CLEAR) hits += this.touch(gx - 1, gy, x, y, a, b)
      else if (inset > CELL - CLEAR) hits += this.touch(gx + 1, gy, x, y, a, b)
      // 이어진 블록 자신의 몸통도 단자 둘레가 아니면 지나지 않으려 한다
      const intoA = !hitA && near(a.node, ca.x, ca.y, x, y, 3)
      const intoB = !hitB && near(b.node, cb.x, cb.y, x, y, 3)
      if ((intoA || intoB) && away(a.at, x, y) && away(b.at, x, y)) {
        hits += Number(intoA) + Number(intoB)
        hitA ||= intoA
        hitB ||= intoB
      }
      if (hits >= limit) return hits
    }
    return hits
  }
}

/** 가장 적은 노드를 건드리는 첫 후보를 고른다. */
function route(index: CellIndex, a: End, b: End, paired: boolean, weight: Wire['w']): Curve {
  let best: Curve | null = null
  let fewest = Infinity
  for (const make of candidates(a, b, paired, weight)) {
    const curve = make()
    const hits = index.hits(a, b, curve, sampleCount(curve), fewest)
    if (hits >= fewest) continue
    fewest = hits
    best = curve
    if (hits === 0) break
  }
  return best!
}

function computeRoutes(c: Circuit): WireShape[] {
  const nodes = new Map(c.nodes.map((n) => [n.id, n]))
  const index = new CellIndex(c.nodes)
  const flipped = flippedDelays(c)
  const links = new Set(c.wires.map((w) => `${w.src}>${w.dst}`))
  return c.wires.map((w) => {
    const from = nodes.get(w.src)!
    const to = nodes.get(w.dst)!
    const a = endOf(from, w.srcPort, flipped.has(from.id))
    const b = endOf(to, w.dstPort, flipped.has(to.id))
    if (from === to) return shapeOf(loop(a, b, w.w))
    return shapeOf(route(index, a, b, links.has(`${w.dst}>${w.src}`), w.w))
  })
}

const known = new WeakMap<Circuit, WireShape[]>()

/** 모든 선의 모양. 같은 회로면 언제나 같은 결과다. 순서는 c.wires 와 같다. */
export function routeWires(c: Circuit): WireShape[] {
  let shapes = known.get(c)
  if (!shapes) {
    shapes = computeRoutes(c)
    known.set(c, shapes)
  }
  return shapes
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
    return node === from ? loop(a, b, 1) : route(new CellIndex(c.nodes), a, b, false, 1)
  }
  const out = unit(sub(to, a.at))
  const start = add(a.at, scaled(out, rim(from, out) + 1))
  const way = sub(to, start)
  return { p0: start, p1: add(start, scaled(way, 1 / 3)), p2: add(start, scaled(way, 2 / 3)), p3: to }
}
