import { canPlace } from '../../core/circuit.ts'
import type { Circuit, CircuitNode } from '../../core/types.ts'
import { type Pt, bodyDistance, cellCenter, cellOf, dist, segmentDistance } from './geometry.ts'
import type { WireShape } from './wires.ts'

/** 판정 반경 (화면 픽셀, 몸통 테두리나 선에서부터) */
export const REACH = { touch: 22, mouse: 9 }
/** 노드 테두리에서 이 안쪽이면 선이 더 가까워도 노드로 본다 */
const NODE_BIAS = 5

export type Target =
  | { kind: 'node'; id: number }
  | { kind: 'wire'; index: number }
  | { kind: 'cell'; gx: number; gy: number }
  | { kind: 'none' }

export function nearestNode(c: Circuit, p: Pt, reach: number): { node: CircuitNode; d: number } | null {
  let best: { node: CircuitNode; d: number } | null = null
  for (const node of c.nodes) {
    const d = bodyDistance(node, p)
    if (d <= reach && (!best || d < best.d)) best = { node, d }
  }
  return best
}

export function nearestWire(shapes: readonly WireShape[], p: Pt, reach: number): { index: number; d: number } | null {
  let best: { index: number; d: number } | null = null
  for (const [index, { samples }] of shapes.entries()) {
    for (let i = 1; i < samples.length; i++) {
      const d = segmentDistance(p, samples[i - 1], samples[i])
      if (d <= reach && (!best || d < best.d)) best = { index, d }
    }
  }
  return best
}

export interface PickOptions {
  scale: number
  touch: boolean
  /** 부품 도구일 때의 판 크기. 빈 칸도 후보가 되어 가장 가까운 것을 고른다 */
  placing: { cols: number; rows: number } | null
}

/** 누른 자리에 있는 것. 노드, 선, 빈 칸 가운데 가장 가까운 것이고 비슷하면 노드가 먼저다. */
export function pick(c: Circuit, shapes: readonly WireShape[], p: Pt, o: PickOptions): Target {
  const reach = (o.touch ? REACH.touch : REACH.mouse) / o.scale
  const node = nearestNode(c, p, reach)
  if (node?.d === 0) return { kind: 'node', id: node.node.id }
  const wire = nearestWire(shapes, p, reach)
  const cell = cellOf(p)
  const free = o.placing && canPlace(c, 'neuron', cell.gx, cell.gy, o.placing.cols, o.placing.rows)
  const toCell = free ? dist(p, cellCenter(cell.gx, cell.gy)) : Infinity
  if (node && node.d <= toCell && node.d <= (wire?.d ?? Infinity) + NODE_BIAS / o.scale) {
    return { kind: 'node', id: node.node.id }
  }
  if (wire && wire.d <= toCell) return { kind: 'wire', index: wire.index }
  return o.placing ? { kind: 'cell', ...cell } : { kind: 'none' }
}
