import {
  FREE_BOARD, MAX_LABEL, MAX_NODES, MAX_WIRES, SEED_MAX, addNode, connect, cropCircuit, footprint, inPorts,
  newBoard, outPorts,
} from './circuit.ts'
import { DELAY_MAX, DELAY_MIN, delayLength } from './expand.ts'
import type {
  Circuit, CircuitNode, InPort, LevelDef, NodeKind, OutPort, PaletteItem, Wire,
} from './types.ts'

/*
 * 형식:  r1.<노드들>.<선들>.<nextId>     글자는 0-9 a-z A-Z - _ . 만 쓴다
 *   노드  종류-id-gx-gy-값[-이름]   '_' 로 잇는다. 종류가 대문자면 고정 장치.
 *         값은 neuron 이면 씨앗, delay 면 길이, 나머지는 0. 이름은 UTF-8 의 16진수.
 *   선    src-dst-모양              모양 = 억제 1 + take 2 + 나가는 단자 * 4
 * 숫자는 모두 36진수다.
 */
const VERSION = 'r1'
const MAX_TEXT = 200_000
/** 저장할 수 있는 좌표의 끝 */
const MAX_COORD = 999
/** nextId 가 이보다 크면 열 때 번호를 새로 매긴다. 편집으로는 여기까지 오지 않는다 */
const MAX_NEXT_ID = 1_000_000_000

const LETTERS: [string, NodeKind][] = [
  ['n', 'neuron'], ['i', 'input'], ['o', 'output'], ['t', 'tonic'], ['d', 'delay'], ['m', 'memory'],
]
const kindOf = new Map(LETTERS)
const letterOf = new Map(LETTERS.map(([letter, kind]) => [kind, letter]))
const OUT_PORTS: OutPort[] = ['out', 'some', 'none']
const IN_PORTS: InPort[] = ['in', 'take']

// ---------- 쓰기 ----------

function toHex(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function encodeCircuit(c: Circuit): string {
  const nodes = c.nodes.map((n) => {
    const letter = letterOf.get(n.kind)!
    const value = n.kind === 'neuron' ? n.seed : n.kind === 'delay' ? delayLength(n) : 0
    const fields = [
      n.locked ? letter.toUpperCase() : letter,
      ...[n.id, n.gx, n.gy, value].map((x) => x.toString(36)),
    ]
    if (n.label) fields.push(toHex(n.label))
    return fields.join('-')
  })
  const wires = c.wires.map((x) => {
    const shape = (x.w === -1 ? 1 : 0) + IN_PORTS.indexOf(x.dstPort) * 2 + OUT_PORTS.indexOf(x.srcPort) * 4
    return [x.src, x.dst, shape].map((v) => v.toString(36)).join('-')
  })
  return [VERSION, nodes.join('_'), wires.join('_'), c.nextId.toString(36)].join('.')
}

// ---------- 읽기 ----------

/** 36진수 한 개. 범위 밖이거나 표준 표기가 아니면 null */
function readInt(text: string, lo: number, hi: number): number | null {
  if (!/^(0|[1-9a-z][0-9a-z]{0,8})$/.test(text)) return null
  const n = parseInt(text, 36)
  return n >= lo && n <= hi ? n : null
}

function readLabel(hex: string): string | null {
  if (!/^([0-9a-f]{2})+$/.test(hex)) return null
  const bytes = Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16))
  try {
    const label = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
    return Array.from(label).length <= MAX_LABEL ? label : null
  } catch {
    return null
  }
}

function readNode(text: string): CircuitNode | null {
  const fields = text.split('-')
  if (fields.length !== 5 && fields.length !== 6) return null
  const letter = fields[0].toLowerCase()
  const kind = kindOf.get(letter)
  if (!kind) return null
  const [lo, hi] = kind === 'neuron' ? [0, SEED_MAX] : kind === 'delay' ? [DELAY_MIN, DELAY_MAX] : [0, 0]
  const id = readInt(fields[1], 1, Number.MAX_SAFE_INTEGER)
  const gx = readInt(fields[2], 0, MAX_COORD)
  const gy = readInt(fields[3], 0, MAX_COORD)
  const value = readInt(fields[4], lo, hi)
  const label = fields.length === 6 ? readLabel(fields[5]) : ''
  if (id === null || gx === null || gy === null || value === null || label === null) return null
  const node: CircuitNode = {
    id, gx, gy, kind, seed: kind === 'neuron' ? value : 0, label, locked: fields[0] !== letter,
  }
  if (kind === 'delay') node.length = value
  return node
}

function readWire(text: string, kinds: ReadonlyMap<number, NodeKind>): Wire | null {
  const fields = text.split('-')
  if (fields.length !== 3) return null
  const src = readInt(fields[0], 1, Number.MAX_SAFE_INTEGER)
  const dst = readInt(fields[1], 1, Number.MAX_SAFE_INTEGER)
  const shape = readInt(fields[2], 0, 11)
  if (src === null || dst === null || shape === null) return null
  const from = kinds.get(src)
  const to = kinds.get(dst)
  const srcPort = OUT_PORTS[shape >> 2]
  const dstPort = IN_PORTS[(shape >> 1) & 1]
  if (!from || !to || !outPorts(from).includes(srcPort) || !inPorts(to).includes(dstPort)) return null
  return { src, srcPort, dst, dstPort, w: shape & 1 ? -1 : 1 }
}

/** 노드 번호를 순서대로 1 부터 다시 매긴다 */
export function renumber({ nodes, wires }: Circuit): Circuit {
  const ids = new Map(nodes.map((n, i) => [n.id, i + 1]))
  return {
    nodes: nodes.map((n) => ({ ...n, id: ids.get(n.id)! })),
    wires: wires.map((x) => ({ ...x, src: ids.get(x.src)!, dst: ids.get(x.dst)! })),
    nextId: nodes.length + 1,
  }
}

/**
 * 잘못된 입력은 예외 없이 null. 저장소가 돌려준 null 이 그대로 들어와도 된다.
 * 받아들인 회로는 상한 안에서 어떻게 편집해도 다시 쓰고 읽을 수 있다.
 */
export function decodeCircuit(text: string): Circuit | null {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null
  const parts = text.split('.')
  if (parts.length !== 4 || parts[0] !== VERSION) return null
  const nodeTexts = parts[1] ? parts[1].split('_') : []
  const wireTexts = parts[2] ? parts[2].split('_') : []
  if (nodeTexts.length > MAX_NODES || wireTexts.length > MAX_WIRES) return null
  const nextId = readInt(parts[3], 1, Number.MAX_SAFE_INTEGER)
  if (nextId === null) return null

  const nodes: CircuitNode[] = []
  const kinds = new Map<number, NodeKind>()
  const cells = new Set<string>()
  for (const nodeText of nodeTexts) {
    const node = readNode(nodeText)
    if (!node || kinds.has(node.id) || node.id >= nextId) return null
    const { w, h } = footprint(node.kind)
    for (let x = node.gx; x < node.gx + w; x++) {
      for (let y = node.gy; y < node.gy + h; y++) {
        const cell = `${x},${y}`
        if (cells.has(cell)) return null
        cells.add(cell)
      }
    }
    kinds.set(node.id, node.kind)
    nodes.push(node)
  }

  const wires: Wire[] = []
  const seen = new Set<string>()
  for (const wireText of wireTexts) {
    const wire = readWire(wireText, kinds)
    if (!wire) return null
    const key = `${wire.src}.${wire.srcPort}.${wire.dst}.${wire.dstPort}`
    if (seen.has(key)) return null
    seen.add(key)
    wires.push(wire)
  }
  const circuit = { nodes, wires, nextId }
  // 번호가 끝에 닿아 있으면 부품을 더 놓았을 때 읽을 수 없는 자릿수가 된다
  return nextId > MAX_NEXT_ID ? renumber(circuit) : circuit
}

// ---------- 판에 얹기 ----------

/** 이 노드를 놓으려면 있어야 하는 도구. 플레이어가 놓을 수 없는 종류면 null */
function toolFor(node: CircuitNode): PaletteItem | null {
  switch (node.kind) {
    case 'neuron': return node.seed > 0 ? 'seed' : 'neuron'
    case 'delay':
    case 'memory': return node.kind
    default: return null
  }
}

/**
 * 저장된 회로를 레벨 판에 얹는다. id 는 새로 매긴다.
 * 고정 장치의 자리는 레벨 정의를 따르고, 레벨에 없는 고정 장치가 있으면 null.
 */
export function loadOnto(level: LevelDef, saved: Circuit): Circuit | null {
  let circuit = newBoard(level)
  const devices = circuit.nodes
  const ids = new Map<number, number>()
  const taken = new Set<number>()

  for (const node of saved.nodes) {
    if (ids.has(node.id)) return null
    if (node.locked) {
      const device = devices.find((d) => d.kind === node.kind && d.label === node.label)
      if (!device || taken.has(device.id)) return null
      taken.add(device.id)
      ids.set(node.id, device.id)
      continue
    }
    const tool = toolFor(node)
    if (!tool || !level.palette.includes(tool)) return null
    const added = addNode(circuit, { ...node, label: '' }, level.cols, level.rows)
    if (!added) return null
    circuit = added.circuit
    ids.set(node.id, added.id)
  }

  for (const x of saved.wires) {
    const src = ids.get(x.src)
    const dst = ids.get(x.dst)
    if (src === undefined || dst === undefined) return null
    const next = connect(circuit, src, x.srcPort, dst, x.dstPort, x.w)
    if (!next) return null
    circuit = next
  }
  return circuit
}

/** 저장된 회로에서 자유 편집 판에 들어가는 부분 */
export const cropFree = (saved: Circuit): Circuit => cropCircuit(saved, FREE_BOARD.cols, FREE_BOARD.rows)

/** 저장된 회로를 자유 편집 판에 얹는다. 판 밖으로 나간 부품이 하나라도 있으면 null. */
export function loadFree(saved: Circuit): Circuit | null {
  return cropFree(saved) === saved ? saved : null
}
