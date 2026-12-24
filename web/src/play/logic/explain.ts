import { MAX_NODES, MAX_WIRES, canPlace, inPorts, outPorts, type Clip } from '../../core/circuit.ts'
import type { Circuit, InPort, NodeKind, OutPort } from '../../core/types.ts'
import { KIND_NAME, type Titles, josa, nodeName } from './names.ts'

/** 놓을 수 없는 이유. 놓을 수 있으면 null */
export function whyNotPlace(
  c: Circuit, kind: NodeKind, gx: number, gy: number, cols: number, rows: number,
): string | null {
  if (c.nodes.length >= MAX_NODES) return `부품은 ${MAX_NODES}개까지 놓을 수 있어요`
  if (canPlace(c, kind, gx, gy, cols, rows)) return null
  if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return '판 밖에는 놓을 수 없어요'
  if (kind === 'memory') return '기억을 놓으려면 가로 2칸, 세로 2칸이 비어 있어야 해요'
  return '이미 찬 칸이에요'
}

/** 이을 수 없는 이유. 이을 수 있으면 null */
export function whyNotConnect(
  c: Circuit, src: number, srcPort: OutPort, dst: number, dstPort: InPort, titles: Titles,
): string | null {
  const from = c.nodes.find((n) => n.id === src)
  const to = c.nodes.find((n) => n.id === dst)
  if (!from || !to) return '이을 곳이 없어요'
  if (!outPorts(from.kind).includes(srcPort)) return `${nodeName(from, titles)}에서는 선이 나갈 수 없어요`
  if (!inPorts(to.kind).includes(dstPort)) return `${nodeName(to, titles)}에는 선이 들어갈 수 없어요`
  if (c.wires.some((w) => w.src === src && w.srcPort === srcPort && w.dst === dst && w.dstPort === dstPort)) {
    return '이미 이어져 있어요'
  }
  return c.wires.length >= MAX_WIRES ? `선은 ${MAX_WIRES}개까지 이을 수 있어요` : null
}

/** 이 판에서 쓸 수 없는 부품이 든 조각이면 그 이유 */
export function whyNotPaste(clip: Clip, allowed: readonly string[]): string | null {
  for (const { kind, seed = 0 } of clip.nodes) {
    if (!allowed.includes(kind)) return `여기서는 ${josa(KIND_NAME[kind], '을', '를')} 쓸 수 없어요`
    if (seed > 0 && !allowed.includes('seed')) return '여기서는 씨앗을 쓸 수 없어요'
  }
  return null
}
