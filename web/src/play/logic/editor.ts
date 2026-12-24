import {
  MAX_LABEL, addNode, connect, copyNodes, moveNodes, pasteNodes, removeNodes, setLength, setSeed, type Clip,
  type NodeSpec,
} from '../../core/circuit.ts'
import type { Circuit, InPort, NodeKind, OutPort } from '../../core/types.ts'
import { whyNotConnect, whyNotPaste, whyNotPlace } from './explain.ts'
import { KIND_NAME, type Titles, josa, nodeName } from './names.ts'
import { wireKey } from './wires.ts'

export type PartTool = 'neuron' | 'seed' | 'delay' | 'memory' | 'input' | 'output' | 'tonic'
export type Tool = 'select' | PartTool | 'erase'

export interface EditorConfig {
  cols: number
  rows: number
  titles: Titles
  /** 놓을 수 있는 부품 */
  parts: readonly PartTool[]
}

export interface Notice { id: number; text: string }

export interface EditorState {
  config: EditorConfig
  circuit: Circuit
  past: readonly Circuit[]
  future: readonly Circuit[]
  /** 문질러 지우는 한 획. 같은 획의 편집은 실행 취소 한 번으로 되돌아간다 */
  stroke: number | null
  tool: Tool
  selection: readonly number[]
  /** 옮기기 버튼을 눌러 옮길 자리를 기다리는 중 */
  moving: boolean
  notice: Notice | null
  /** 지금까지 띄운 알림 수. 같은 문장이 다시 떠도 새 알림으로 구분한다 */
  notices: number
}

export type EditorAction =
  | { type: 'tool'; tool: Tool }
  | { type: 'select'; ids: readonly number[] }
  | { type: 'moving'; on: boolean }
  | { type: 'place'; gx: number; gy: number }
  | { type: 'connect'; src: number; srcPort: OutPort; dst: number; dstPort: InPort }
  | { type: 'toggle'; wire: string }
  | { type: 'erase'; nodes: readonly number[]; wires: readonly string[]; stroke?: number }
  | { type: 'move'; ids: readonly number[]; dx: number; dy: number }
  | { type: 'seed'; id: number; seed: number }
  | { type: 'length'; id: number; length: number }
  | { type: 'rename'; id: number; label: string }
  | { type: 'duplicate' }
  | { type: 'paste'; clip: Clip | null; gx: number; gy: number }
  | { type: 'reset'; circuit: Circuit }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'say'; text: string }
  | { type: 'hush'; id: number }

const HISTORY = 200

export function startEditor(config: EditorConfig, circuit: Circuit): EditorState {
  return {
    config, circuit, past: [], future: [], stroke: null, tool: config.parts[0] ?? 'select', selection: [],
    moving: false, notice: null, notices: 0,
  }
}

export const isPart = (tool: Tool): tool is PartTool => tool !== 'select' && tool !== 'erase'
export const kindOf = (tool: PartTool): NodeKind => (tool === 'seed' ? 'neuron' : tool)

function say(s: EditorState, text: string): EditorState {
  return { ...s, notice: { id: s.notices + 1, text }, notices: s.notices + 1 }
}

function alive(selection: readonly number[], circuit: Circuit): readonly number[] {
  const ids = new Set(circuit.nodes.map((n) => n.id))
  return selection.every((id) => ids.has(id)) ? selection : selection.filter((id) => ids.has(id))
}

function commit(s: EditorState, circuit: Circuit, patch: Partial<EditorState> = {}): EditorState {
  if (circuit === s.circuit) return s
  const joined = patch.stroke != null && patch.stroke === s.stroke
  return {
    ...s, notice: null, moving: false, stroke: null, ...patch,
    circuit,
    past: joined ? s.past : [...s.past, s.circuit].slice(-HISTORY),
    future: [],
    selection: alive(patch.selection ?? s.selection, circuit),
  }
}

function travel(s: EditorState, back: boolean): EditorState {
  const from = back ? s.past : s.future
  const circuit = from.at(-1)
  if (!circuit) return s
  const rest = from.slice(0, -1)
  return {
    ...s, circuit, stroke: null, notice: null, moving: false,
    past: back ? rest : [...s.past, s.circuit],
    future: back ? [...s.future, s.circuit] : rest,
    selection: alive(s.selection, circuit),
  }
}

/** "입력 1", "입력 2" 가운데 아직 쓰지 않은 가장 작은 번호 */
export function freshLabel(c: Circuit, kind: NodeKind): string {
  const base = kind === 'tonic' ? '상시' : KIND_NAME[kind]
  const used = new Set(c.nodes.map((n) => n.label))
  let i = 1
  while (used.has(`${base} ${i}`)) i++
  return `${base} ${i}`
}

function specOf(tool: PartTool, c: Circuit, gx: number, gy: number): NodeSpec {
  const kind = kindOf(tool)
  const device = kind === 'input' || kind === 'output' || kind === 'tonic'
  return {
    kind, gx, gy,
    seed: tool === 'seed' ? 1 : 0,
    length: kind === 'delay' ? 4 : undefined,
    label: device ? freshLabel(c, kind) : '',
    locked: false,
  }
}

/** (gx, gy) 에서 가장 가까운 빈 자리에 붙인다. 거리가 같으면 위, 왼쪽이 먼저다. */
export function pasteNear(
  c: Circuit, clip: Clip, gx: number, gy: number, cols: number, rows: number,
): { circuit: Circuit; ids: number[] } | null {
  const spots = Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) }))
  const far = (p: { x: number; y: number }) => (p.x - gx) ** 2 + (p.y - gy) ** 2
  for (const { x, y } of spots.sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x)) {
    const pasted = pasteNodes(c, clip, x, y, cols, rows)
    if (pasted) return pasted
  }
  return null
}

function paste(s: EditorState, clip: Clip, gx: number, gy: number): EditorState {
  const { cols, rows, parts } = s.config
  const why = whyNotPaste(clip, parts)
  if (why) return say(s, why)
  const pasted = pasteNear(s.circuit, clip, gx, gy, cols, rows)
  if (!pasted) return say(s, '붙여넣을 빈자리가 없어요')
  // 붙인 것을 바로 끌어 옮길 수 있게 고르기 도구로 바꾼다
  return commit(s, pasted.circuit, { selection: pasted.ids, tool: 'select' })
}

export function reduceEditor(s: EditorState, a: EditorAction): EditorState {
  const { circuit: c } = s
  const { cols, rows, titles } = s.config
  switch (a.type) {
    case 'tool':
      return { ...s, tool: a.tool, moving: false, selection: a.tool === 'select' ? s.selection : [] }
    case 'select':
      return { ...s, selection: a.ids, moving: false }
    case 'moving':
      return { ...s, moving: a.on }
    case 'place': {
      if (!isPart(s.tool)) return s
      const why = whyNotPlace(c, kindOf(s.tool), a.gx, a.gy, cols, rows)
      if (why) return say(s, why)
      const added = addNode(c, specOf(s.tool, c, a.gx, a.gy), cols, rows)
      return added ? commit(s, added.circuit, { selection: [] }) : s
    }
    case 'connect': {
      const next = connect(c, a.src, a.srcPort, a.dst, a.dstPort)
      if (next) return commit(s, next)
      return say(s, whyNotConnect(c, a.src, a.srcPort, a.dst, a.dstPort, titles) ?? '이을 수 없어요')
    }
    case 'toggle': {
      if (!c.wires.some((w) => wireKey(w) === a.wire)) return s
      return commit(s, {
        ...c, wires: c.wires.map((w) => (wireKey(w) === a.wire ? { ...w, w: w.w === 1 ? -1 : 1 } : w)),
      })
    }
    case 'erase': {
      const nodes = c.nodes.filter((n) => a.nodes.includes(n.id))
      const removable = nodes.filter((n) => !n.locked).map((n) => n.id)
      const wires = new Set(a.wires)
      const kept = c.wires.filter((w) => !wires.has(wireKey(w)))
      if (removable.length === 0 && kept.length === c.wires.length) {
        return nodes.length > 0 ? say(s, `${josa(nodeName(nodes[0], titles), '은', '는')} 지울 수 없어요`) : s
      }
      return commit(s, removeNodes({ ...c, wires: kept }, removable), { stroke: a.stroke ?? null })
    }
    case 'move': {
      if (a.dx === 0 && a.dy === 0) return { ...s, moving: false }
      const next = moveNodes(c, a.ids, a.dx, a.dy, cols, rows)
      if (next) return commit(s, next)
      const free = c.nodes.some((n) => a.ids.includes(n.id) && !n.locked)
      return say(s, free ? '거기에는 자리가 없어요' : '고정된 장치는 옮길 수 없어요')
    }
    case 'seed': {
      const n = c.nodes.find((x) => x.id === a.id)
      const next = setSeed(c, a.id, a.seed)
      return next.nodes.find((x) => x.id === a.id)?.seed === n?.seed ? s : commit(s, next)
    }
    case 'length': {
      const n = c.nodes.find((x) => x.id === a.id)
      const next = setLength(c, a.id, a.length)
      return next.nodes.find((x) => x.id === a.id)?.length === n?.length ? s : commit(s, next)
    }
    case 'rename': {
      const label = Array.from(a.label.trim()).slice(0, MAX_LABEL).join('')
      const n = c.nodes.find((x) => x.id === a.id)
      if (!n || n.locked || !label || label === n.label) return s
      return commit(s, { ...c, nodes: c.nodes.map((x) => (x === n ? { ...x, label } : x)) })
    }
    case 'duplicate': {
      const clip = copyNodes(c, s.selection)
      if (clip.nodes.length === 0) return say(s, '고정된 장치는 복제할 수 없어요')
      const picked = c.nodes.filter((n) => !n.locked && s.selection.includes(n.id))
      return paste(s, clip, Math.min(...picked.map((n) => n.gx)), Math.min(...picked.map((n) => n.gy)))
    }
    case 'paste':
      return a.clip ? paste(s, a.clip, a.gx, a.gy) : say(s, '복사한 것이 없어요')
    case 'reset': {
      if (c.wires.length === 0 && c.nodes.length === a.circuit.nodes.length) return say(s, '이미 빈 판이에요')
      // 지운 노드의 번호를 다시 쓰지 않는다
      return commit(s, { ...a.circuit, nextId: Math.max(c.nextId, a.circuit.nextId) }, { selection: [] })
    }
    case 'undo': return travel(s, true)
    case 'redo': return travel(s, false)
    case 'say': return say(s, a.text)
    case 'hush': return s.notice?.id === a.id ? { ...s, notice: null } : s
  }
}
