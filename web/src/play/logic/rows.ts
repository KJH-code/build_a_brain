import type { Circuit, CircuitNode, LevelDef } from '../../core/types.ts'
import { nodeName, type Titles } from './names.ts'
import type { Recording } from './recording.ts'

export interface Mark { t: number; n: number }
export interface Row {
  key: string
  name: string
  kind: 'in' | 'out' | 'example'
  /** 입력 구분색 번호 1..3 */
  tint: number
  marks: Mark[]
  /** 이 틱보다 먼저 도착하면 실패 */
  earliest?: number
}

/** 노드가 발화했거나(입력) 받은(출력) 틱 */
export function marksOf(rec: Recording, node: CircuitNode | undefined): Mark[] {
  const prim = node && rec.map.get(node.id)?.all[0]
  const slot = prim === undefined ? undefined : rec.slot.get(prim)
  if (!node || slot === undefined) return []
  const marks: Mark[] = []
  for (let t = Math.max(0, rec.first); t <= rec.last; t++) {
    const frame = rec.frame(t)
    const n = node.kind === 'output' ? frame.recv[slot] : Number(frame.fired[slot])
    if (n > 0) marks.push({ t, n })
  }
  return marks
}

export const device = (c: Circuit, kind: 'input' | 'output', name: string) => (
  c.nodes.find((n) => n.locked && n.kind === kind && n.label === name)
)

export function levelRows(level: LevelDef, circuit: Circuit, rec: Recording, example: Recording): Row[] {
  const inputs = level.inputs.map(({ name, title }, i): Row => ({
    key: `in:${name}`, name: title, kind: 'in', tint: (i % 3) + 1, marks: marksOf(rec, device(circuit, 'input', name)),
  }))
  const outputs = level.outputs.flatMap(({ name, title }): Row[] => [
    {
      key: `out:${name}`, name: title, kind: 'out', tint: 0, earliest: level.earliest[name],
      marks: marksOf(rec, device(circuit, 'output', name)),
    },
    {
      key: `ref:${name}`, name: '예시', kind: 'example', tint: 0,
      marks: marksOf(example, device(level.reference, 'output', name)),
    },
  ])
  return [...inputs, ...outputs]
}

export function freeRows(circuit: Circuit, rec: Recording, titles: Titles): Row[] {
  const inputs = circuit.nodes.filter((n) => n.kind === 'input')
  const outputs = circuit.nodes.filter((n) => n.kind === 'output')
  return [...inputs, ...outputs].map((n, i) => ({
    key: String(n.id), name: nodeName(n, titles), kind: n.kind === 'input' ? 'in' : 'out',
    tint: n.kind === 'input' ? (i % 3) + 1 : 0, marks: marksOf(rec, n),
  }))
}
