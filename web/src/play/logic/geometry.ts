import { footprint } from '../../core/circuit.ts'
import { delayLength } from '../../core/expand.ts'
import type { Circuit, CircuitNode, InPort, OutPort } from '../../core/types.ts'

/** 판 좌표계의 치수. 화면 픽셀은 여기에 배율을 곱한 것이다. */
export const CELL = 80
export const R = 21
/** 지연선 몸통의 절반 길이와 절반 두께 */
export const AXON = { half: 30, thick: 10 }
/** 기억 몸통의 절반 폭 */
export const MEMORY_HALF = 64

/** 기억 고리의 반지름과 신호가 도는 네 자리 (위에서 시계 방향) */
export const MEMORY_RING = 27
export const RING_BEADS = [[0, -MEMORY_RING], [MEMORY_RING, 0], [0, MEMORY_RING], [-MEMORY_RING, 0]] as const

export interface Pt { x: number; y: number }
export interface Curve { p0: Pt; p1: Pt; p2: Pt; p3: Pt }

export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y })
export const scaled = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k })
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y)
export function unit(a: Pt): Pt {
  const d = Math.hypot(a.x, a.y)
  return d === 0 ? { x: 1, y: 0 } : { x: a.x / d, y: a.y / d }
}

export function center(n: Pick<CircuitNode, 'kind' | 'gx' | 'gy'>): Pt {
  const { w, h } = footprint(n.kind)
  return { x: (n.gx + w / 2) * CELL, y: (n.gy + h / 2) * CELL }
}

export function cellCenter(gx: number, gy: number): Pt {
  return { x: (gx + 0.5) * CELL, y: (gy + 0.5) * CELL }
}

export function cellOf(p: Pt): { gx: number; gy: number } {
  return { gx: Math.floor(p.x / CELL), gy: Math.floor(p.y / CELL) }
}

/** 기억의 단자 자리 (중심 기준) */
export const MEMORY_PORTS: Record<'in' | 'take' | 'some' | 'none', Pt> = {
  in: { x: -MEMORY_HALF, y: -40 },
  take: { x: -MEMORY_HALF, y: 40 },
  some: { x: MEMORY_HALF, y: -40 },
  none: { x: MEMORY_HALF, y: 40 },
}

/**
 * 왼쪽으로 흐르게 그릴 지연선들. 이어진 이웃이 놓인 방향을 따른다.
 * 이웃이 없거나 치우치지 않으면 오른쪽으로 흐른다.
 */
export function flippedDelays(c: Circuit): Set<number> {
  const at = new Map(c.nodes.map((n) => [n.id, center(n).x]))
  const pull = new Map<number, number>()
  for (const { src, dst } of c.wires) {
    const dx = (at.get(dst) ?? 0) - (at.get(src) ?? 0)
    pull.set(src, (pull.get(src) ?? 0) + dx)
    pull.set(dst, (pull.get(dst) ?? 0) + dx)
  }
  return new Set(c.nodes.filter((n) => n.kind === 'delay' && (pull.get(n.id) ?? 0) < 0).map((n) => n.id))
}

export function portAt(n: CircuitNode, port: InPort | OutPort, flipped: boolean): Pt {
  const c = center(n)
  if (n.kind === 'memory' && port !== 'out') return add(c, MEMORY_PORTS[port])
  if (n.kind === 'delay') {
    const side = (port === 'out') === flipped ? -1 : 1
    return { x: c.x + side * AXON.half, y: c.y }
  }
  return c
}

export function nearestPort<P extends InPort | OutPort>(n: CircuitNode, ports: readonly P[], p: Pt): P {
  return ports.reduce((best, port) => (
    dist(portAt(n, port, false), p) < dist(portAt(n, best, false), p) ? port : best
  ))
}

/** 노드 몸통까지의 거리. 몸통 안이면 0 */
export function bodyDistance(n: CircuitNode, p: Pt): number {
  const c = center(n)
  const dx = Math.abs(p.x - c.x)
  const dy = Math.abs(p.y - c.y)
  if (n.kind === 'memory') return Math.hypot(Math.max(0, dx - MEMORY_HALF), Math.max(0, dy - MEMORY_HALF))
  if (n.kind === 'delay') return Math.max(0, Math.hypot(Math.max(0, dx - AXON.half), dy) - AXON.thick)
  return Math.max(0, Math.hypot(dx, dy) - R)
}

export function pointOn({ p0, p1, p2, p3 }: Curve, t: number): Pt {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

export function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a)
  const len = ab.x * ab.x + ab.y * ab.y
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len))
  return dist(p, { x: a.x + ab.x * t, y: a.y + ab.y * t })
}

const num = (v: number) => Math.round(v * 10) / 10

export function curvePath({ p0, p1, p2, p3 }: Curve): string {
  return `M${num(p0.x)} ${num(p0.y)}C${num(p1.x)} ${num(p1.y)} ${num(p2.x)} ${num(p2.y)} ${num(p3.x)} ${num(p3.y)}`
}

/** 지연선의 마디: 길이만큼의 칸을 몸통 안에 고르게 나눈다 (중심 기준, 신호가 지나는 순서) */
export function axonSegments(n: CircuitNode, flipped: boolean): { x: number; w: number }[] {
  const k = delayLength(n)
  const inner = AXON.half * 2 - 8
  const pitch = inner / k
  const gap = Math.min(3, pitch * 0.28)
  return Array.from({ length: k }, (_, i) => {
    const slot = flipped ? k - 1 - i : i
    return { x: -inner / 2 + slot * pitch + gap / 2, w: pitch - gap }
  })
}

/** 노드 번호로 정해지는 가지돌기. 같은 번호면 언제나 같은 모양이다. */
export function dendrites(id: number): string {
  let h = Math.imul(id + 11, 0x9e3779b1) >>> 0
  const next = () => {
    h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x6d2b79f5) >>> 0
    return (h >>> 8) / 0x1000000
  }
  const count = 5 + Math.floor(next() * 3)
  const turn = next() * Math.PI * 2
  let d = ''
  for (let i = 0; i < count; i++) {
    const a = turn + ((i + (next() - 0.5) * 0.55) * Math.PI * 2) / count
    const len = 5 + next() * 5
    const at = (r: number, da = 0) => `${num(Math.cos(a + da) * r)} ${num(Math.sin(a + da) * r)}`
    d += `M${at(R)}L${at(R + len)}`
    if (next() > 0.4) d += `L${at(R + len + 4, 0.16)}M${at(R + len)}L${at(R + len + 4, -0.16)}`
  }
  return d
}
