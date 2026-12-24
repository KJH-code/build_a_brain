import { DELAY_MAX, DELAY_MIN, clampInt, delayLength, expand, inPorts, outPorts } from './expand.ts'
import type {
  Circuit, CircuitNode, InPort, LevelDef, NodeKind, OutPort, Score, Weight, Wire,
} from './types.ts'

export { inPorts, outPorts }

/** 저장·공유할 수 있는 회로의 상한. 편집에서도 이 위로는 늘어나지 않는다. */
export const MAX_NODES = 400
export const MAX_WIRES = 2000
/** 장치 이름의 최대 글자 수 */
export const MAX_LABEL = 40
export const SEED_MAX = 9

/** 자유 편집 판의 크기 */
export const FREE_BOARD = { cols: 24, rows: 14 }

export type Board = Pick<LevelDef, 'cols' | 'rows' | 'inputs' | 'outputs'>

export interface NodeSpec {
  kind: NodeKind
  gx: number
  gy: number
  seed?: number
  length?: number
  label?: string
  locked?: boolean
}

/** 복사한 조각. 좌표는 조각의 왼쪽 위가 기준이고, 선의 양 끝은 nodes 의 순번이다. */
export interface Clip {
  nodes: NodeSpec[]
  wires: Wire[]
}

// ---------- 판 ----------

export function emptyCircuit(): Circuit {
  return { nodes: [], wires: [], nextId: 1 }
}

/** 고정 장치만 놓인 판. 장치 자리가 잘못된 레벨이면 예외를 던진다. */
export function newBoard(level: Board): Circuit {
  let circuit = emptyCircuit()
  const place = (kind: NodeKind, devices: LevelDef['inputs']) => {
    for (const { name, gx, gy } of devices) {
      const added = addNode(circuit, { kind, gx, gy, label: name, locked: true }, level.cols, level.rows)
      if (!added) throw new Error(`장치를 놓을 수 없다: ${name} (${gx}, ${gy})`)
      circuit = added.circuit
    }
  }
  place('input', level.inputs)
  place('output', level.outputs)
  return circuit
}

// ---------- 격자 ----------

export function footprint(kind: NodeKind): { w: number; h: number } {
  return kind === 'memory' ? { w: 2, h: 2 } : { w: 1, h: 1 }
}

export function nodeAt(c: Circuit, gx: number, gy: number): CircuitNode | undefined {
  return c.nodes.find((n) => {
    const { w, h } = footprint(n.kind)
    return gx >= n.gx && gx < n.gx + w && gy >= n.gy && gy < n.gy + h
  })
}

export function canPlace(
  c: Circuit, kind: NodeKind, gx: number, gy: number, cols: number, rows: number,
  ignore?: ReadonlySet<number>,
): boolean {
  const { w, h } = footprint(kind)
  if (!Number.isInteger(gx) || !Number.isInteger(gy)) return false
  if (gx < 0 || gy < 0 || gx + w > cols || gy + h > rows) return false
  return c.nodes.every((n) => {
    if (ignore?.has(n.id)) return true
    const f = footprint(n.kind)
    return gx + w <= n.gx || n.gx + f.w <= gx || gy + h <= n.gy || n.gy + f.h <= gy
  })
}

/** 통째로 판 안에 있는 부품과 그 사이의 선만 남긴다. 버릴 것이 없으면 받은 회로 그대로다 */
export function cropCircuit(c: Circuit, cols: number, rows: number): Circuit {
  const nodes = c.nodes.filter(({ kind, gx, gy }) => {
    const { w, h } = footprint(kind)
    return gx >= 0 && gy >= 0 && gx + w <= cols && gy + h <= rows
  })
  if (nodes.length === c.nodes.length) return c
  const left = new Set(nodes.map((n) => n.id))
  return { ...c, nodes, wires: c.wires.filter((x) => left.has(x.src) && left.has(x.dst)) }
}

// ---------- 노드 ----------

export function addNode(
  c: Circuit, spec: NodeSpec, cols: number, rows: number,
): { circuit: Circuit; id: number } | null {
  const { kind, gx, gy, seed = 0, label = '', locked = false } = spec
  if (c.nodes.length >= MAX_NODES || !canPlace(c, kind, gx, gy, cols, rows)) return null
  const id = c.nextId
  const node: CircuitNode = {
    id, gx, gy, kind,
    seed: kind === 'neuron' ? clampInt(seed, 0, SEED_MAX) : 0,
    label: Array.from(label).slice(0, MAX_LABEL).join(''),
    locked,
  }
  if (kind === 'delay') node.length = delayLength(spec)
  return { circuit: { ...c, nodes: [...c.nodes, node], nextId: id + 1 }, id }
}

export function removeNodes(c: Circuit, ids: Iterable<number>): Circuit {
  const targets = new Set(ids)
  const nodes = c.nodes.filter((n) => n.locked || !targets.has(n.id))
  const left = new Set(nodes.map((n) => n.id))
  return { ...c, nodes, wires: c.wires.filter((w) => left.has(w.src) && left.has(w.dst)) }
}

/** 고정 장치는 제자리에 두고 나머지를 옮긴다. 옮길 노드가 없거나 자리가 없으면 null. */
export function moveNodes(
  c: Circuit, ids: Iterable<number>, dx: number, dy: number, cols: number, rows: number,
): Circuit | null {
  const targets = new Set(ids)
  const moving = new Set(c.nodes.filter((n) => !n.locked && targets.has(n.id)).map((n) => n.id))
  if (moving.size === 0) return null
  // 함께 옮기는 노드끼리는 간격이 그대로라 서로 겹칠 수 없다
  const fits = c.nodes.every(
    (n) => !moving.has(n.id) || canPlace(c, n.kind, n.gx + dx, n.gy + dy, cols, rows, moving),
  )
  if (!fits) return null
  return {
    ...c,
    nodes: c.nodes.map((n) => (moving.has(n.id) ? { ...n, gx: n.gx + dx, gy: n.gy + dy } : n)),
  }
}

function updateNode(c: Circuit, id: number, kind: NodeKind, patch: Partial<CircuitNode>): Circuit {
  return { ...c, nodes: c.nodes.map((n) => (n.id === id && n.kind === kind ? { ...n, ...patch } : n)) }
}

export function setSeed(c: Circuit, id: number, seed: number): Circuit {
  return updateNode(c, id, 'neuron', { seed: clampInt(seed, 0, SEED_MAX) })
}

export function setLength(c: Circuit, id: number, length: number): Circuit {
  return updateNode(c, id, 'delay', { length: clampInt(length, DELAY_MIN, DELAY_MAX) })
}

// ---------- 선 ----------

/** 노드가 없거나, 그 종류에 없는 단자이거나, 이미 이어져 있으면 null */
export function connect(
  c: Circuit, src: number, srcPort: OutPort, dst: number, dstPort: InPort, w: Weight = 1,
): Circuit | null {
  const from = c.nodes.find((n) => n.id === src)
  const to = c.nodes.find((n) => n.id === dst)
  if (!from || !to || c.wires.length >= MAX_WIRES) return null
  if (!outPorts(from.kind).includes(srcPort) || !inPorts(to.kind).includes(dstPort)) return null
  const exists = c.wires.some(
    (x) => x.src === src && x.srcPort === srcPort && x.dst === dst && x.dstPort === dstPort,
  )
  return exists ? null : { ...c, wires: [...c.wires, { src, srcPort, dst, dstPort, w }] }
}

export function removeWire(c: Circuit, index: number): Circuit {
  return { ...c, wires: c.wires.filter((_, i) => i !== index) }
}

/** 흥분과 억제를 바꾼다 */
export function toggleWire(c: Circuit, index: number): Circuit {
  return { ...c, wires: c.wires.map((x, i) => (i === index ? { ...x, w: x.w === 1 ? -1 : 1 } : x)) }
}

// ---------- 복사 ----------

/** 고정 장치는 복사하지 않는다. 선은 양 끝이 모두 복사될 때만 따라간다. */
export function copyNodes(c: Circuit, ids: Iterable<number>): Clip {
  const targets = new Set(ids)
  const picked = c.nodes.filter((n) => !n.locked && targets.has(n.id))
  const left = Math.min(...picked.map((n) => n.gx))
  const top = Math.min(...picked.map((n) => n.gy))
  const order = new Map(picked.map((n, i) => [n.id, i]))
  return {
    nodes: picked.map(({ kind, gx, gy, seed, length, label }) => (
      { kind, gx: gx - left, gy: gy - top, seed, length, label }
    )),
    wires: c.wires.flatMap((x) => {
      const src = order.get(x.src)
      const dst = order.get(x.dst)
      return src === undefined || dst === undefined ? [] : [{ ...x, src, dst }]
    }),
  }
}

export function pasteNodes(
  c: Circuit, clip: Clip, gx: number, gy: number, cols: number, rows: number,
): { circuit: Circuit; ids: number[] } | null {
  let circuit = c
  const ids: number[] = []
  for (const spec of clip.nodes) {
    const added = addNode(circuit, { ...spec, gx: spec.gx + gx, gy: spec.gy + gy }, cols, rows)
    if (!added) return null
    circuit = added.circuit
    ids.push(added.id)
  }
  for (const x of clip.wires) {
    const next = connect(circuit, ids[x.src], x.srcPort, ids[x.dst], x.dstPort, x.w)
    if (!next) return null
    circuit = next
  }
  return { circuit, ids }
}

// ---------- 점수 ----------

/** 블록은 펼친 수로 센다. 고정 장치는 뉴런 수에서 뺀다. */
export function score(c: Circuit): Score {
  const { net, map } = expand(c)
  const fixed = c.nodes.reduce((sum, n) => sum + (n.locked ? map.get(n.id)!.all.length : 0), 0)
  return { neurons: net.neurons.length - fixed, synapses: net.synapses.length }
}
