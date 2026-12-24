import { describe, expect, it } from 'vitest'
import {
  MAX_NODES, addNode, canPlace, connect, copyNodes, emptyCircuit, inPorts, moveNodes, newBoard, nodeAt,
  outPorts, pasteNodes, removeNodes, removeWire, score, setLength, setSeed, toggleWire,
} from './circuit.ts'
import type { Circuit } from './types.ts'

const COLS = 6
const ROWS = 4

/** 회로와 그 안의 모든 것을 얼려서, 고치려 들면 예외가 나게 한다 */
function freeze(c: Circuit): Circuit {
  c.nodes.forEach(Object.freeze)
  c.wires.forEach(Object.freeze)
  Object.freeze(c.nodes)
  Object.freeze(c.wires)
  return Object.freeze(c)
}

/** 1 눈(고정) (0,0)   2 근육(고정) (5,0)   3 뉴런 (2,0)   4 기억 (2,1)~(3,2) */
function sample(): Circuit {
  let c = newBoard({
    cols: COLS, rows: ROWS,
    inputs: [{ name: 'eye', title: '눈', gx: 0, gy: 0 }],
    outputs: [{ name: 'out', title: '근육', gx: 5, gy: 0 }],
  })
  c = addNode(c, { kind: 'neuron', gx: 2, gy: 0 }, COLS, ROWS)!.circuit
  c = addNode(c, { kind: 'memory', gx: 2, gy: 1 }, COLS, ROWS)!.circuit
  c = connect(c, 1, 'out', 3, 'in')!
  c = connect(c, 3, 'out', 4, 'take')!
  c = connect(c, 4, 'some', 2, 'in', -1)!
  return freeze(c)
}

describe('판과 격자', () => {
  it('고정 장치를 inputs, outputs 순서로 놓는다', () => {
    expect(sample().nodes.slice(0, 2)).toMatchObject([
      { id: 1, kind: 'input', label: 'eye', locked: true },
      { id: 2, kind: 'output', label: 'out', locked: true },
    ])
  })

  it('격자 밖 장치가 있는 레벨은 예외다', () => {
    const outputs = [{ name: 'x', title: '', gx: COLS, gy: 0 }]
    expect(() => newBoard({ cols: COLS, rows: ROWS, inputs: [], outputs })).toThrow()
  })

  it('기억은 2x2 칸 전체로 잡힌다', () => {
    const c = sample()
    for (const [x, y] of [[2, 1], [3, 1], [2, 2], [3, 2]]) expect(nodeAt(c, x, y)?.id).toBe(4)
    for (const [x, y] of [[1, 1], [4, 1], [2, 3], [-1, 0]]) expect(nodeAt(c, x, y)).toBeUndefined()
  })

  it('겹치거나 격자를 벗어나거나 정수가 아닌 자리는 거부한다', () => {
    const c = sample()
    const can = (kind: 'neuron' | 'memory', x: number, y: number) => canPlace(c, kind, x, y, COLS, ROWS)
    expect(can('neuron', 5, 3)).toBe(true)
    expect(can('memory', 4, 2)).toBe(true)
    expect(can('memory', 5, 2)).toBe(false)
    expect(can('memory', 4, 3)).toBe(false)
    expect(can('memory', 1, 0)).toBe(false)
    expect(can('neuron', 3, 2)).toBe(false)
    expect(can('neuron', -1, 0)).toBe(false)
    expect(can('neuron', 1.5, 0)).toBe(false)
    expect(can('neuron', NaN, 0)).toBe(false)
    expect(canPlace(c, 'neuron', 3, 2, COLS, ROWS, new Set([4]))).toBe(true)
  })
})

describe('노드 편집', () => {
  it('씨앗과 길이를 범위로 자르고, 다른 종류에는 싣지 않는다', () => {
    const add = (spec: object) =>
      addNode(emptyCircuit(), { kind: 'neuron', gx: 0, gy: 0, ...spec }, 1, 1)!.circuit
    expect(add({ seed: 99 }).nodes[0].seed).toBe(9)
    expect(add({ seed: -1 }).nodes[0].seed).toBe(0)
    expect(add({ kind: 'delay', length: 99, seed: 3 }).nodes[0]).toMatchObject({ length: 16, seed: 0 })
    expect(add({ kind: 'delay' }).nodes[0].length).toBe(2)
    expect(setSeed(add({}), 1, NaN).nodes[0].seed).toBe(0)
    expect(setSeed(add({}), 1, Infinity).nodes[0].seed).toBe(9)
    expect(setSeed(add({ kind: 'delay' }), 1, 3).nodes[0].seed).toBe(0)
    expect(setLength(add({ kind: 'delay' }), 1, 0).nodes[0].length).toBe(2)
    expect(setLength(add({}), 1, 5).nodes[0]).not.toHaveProperty('length')
  })

  it('노드 수 상한을 넘기지 않는다', () => {
    let c = emptyCircuit()
    for (let i = 0; i < MAX_NODES; i++) c = addNode(c, { kind: 'neuron', gx: i, gy: 0 }, 999, 1)!.circuit
    expect(addNode(c, { kind: 'neuron', gx: MAX_NODES, gy: 0 }, 999, 1)).toBeNull()
  })

  it('지우면 붙은 선도 사라지고, 고정 장치와 id 순번은 남는다', () => {
    const c = removeNodes(sample(), [1, 3, 99])
    expect(c.nodes.map((n) => n.id)).toEqual([1, 2, 4])
    expect(c.wires).toHaveLength(1)
    expect(addNode(c, { kind: 'neuron', gx: 2, gy: 0 }, COLS, ROWS)!.id).toBe(5)
  })

  it('함께 옮기는 노드끼리는 서로 막지 않는다', () => {
    const c = sample()
    expect(moveNodes(c, [3, 4], 0, 1, COLS, ROWS)!.nodes.slice(2)).toMatchObject([
      { gx: 2, gy: 1 }, { gx: 2, gy: 2 },
    ])
    expect(moveNodes(c, [3], 0, 1, COLS, ROWS)).toBeNull()
    expect(moveNodes(c, [3, 4], 0, 2, COLS, ROWS)).toBeNull()
    expect(moveNodes(c, [3], 0.5, 0, COLS, ROWS)).toBeNull()
  })

  it('고정 장치는 옮기지 않는다', () => {
    const c = sample()
    expect(moveNodes(c, [1], 1, 0, COLS, ROWS)).toBeNull()
    expect(moveNodes(c, [], 1, 0, COLS, ROWS)).toBeNull()
    const moved = moveNodes(c, [1, 3], 1, 0, COLS, ROWS)!
    expect(moved.nodes[0].gx).toBe(0)
    expect(moved.nodes[2].gx).toBe(3)
    expect(moveNodes(c, [2, 3], 3, 0, COLS, ROWS)).toBeNull()
  })
})

describe('선 편집', () => {
  it('종류마다 단자가 다르다', () => {
    expect([inPorts('input'), outPorts('input')]).toEqual([[], ['out']])
    expect([inPorts('output'), outPorts('output')]).toEqual([['in'], []])
    expect([inPorts('memory'), outPorts('memory')]).toEqual([['in', 'take'], ['some', 'none']])
    expect([inPorts('delay'), outPorts('delay')]).toEqual([['in'], ['out']])
  })

  it('없는 노드, 없는 단자, 겹치는 선은 거부한다', () => {
    const c = sample()
    expect(connect(c, 1, 'out', 99, 'in')).toBeNull()
    expect(connect(c, 99, 'out', 3, 'in')).toBeNull()
    expect(connect(c, 3, 'out', 1, 'in')).toBeNull()
    expect(connect(c, 2, 'out', 3, 'in')).toBeNull()
    expect(connect(c, 3, 'out', 3, 'take')).toBeNull()
    expect(connect(c, 3, 'some', 4, 'in')).toBeNull()
    expect(connect(c, 4, 'out', 3, 'in')).toBeNull()
    expect(connect(c, 1, 'out', 3, 'in', -1)).toBeNull()
    expect(connect(c, 3, 'out', 3, 'in')!.wires).toHaveLength(4)
    expect(connect(c, 3, 'out', 4, 'in')!.wires).toHaveLength(4)
  })

  it('지우기와 뒤집기는 그 선만 바꾼다. 없는 순번이면 그대로다', () => {
    const c = sample()
    expect(removeWire(c, 0).wires).toEqual(c.wires.slice(1))
    expect(toggleWire(c, 0).wires.map((x) => x.w)).toEqual([-1, 1, -1])
    expect(toggleWire(toggleWire(c, 2), 2)).toEqual(c)
    expect(removeWire(c, 9)).toEqual(c)
    expect(toggleWire(c, -1)).toEqual(c)
  })
})

describe('복사와 붙여넣기', () => {
  it('안쪽 선만 따라가고 고정 장치는 빠진다', () => {
    const c = removeNodes(sample(), [])
    const wide = COLS * 2
    const clip = copyNodes(c, [1, 3, 4])
    expect(clip.nodes.map((n) => [n.gx, n.gy])).toEqual([[0, 0], [0, 1]])
    const pasted = pasteNodes(c, clip, 7, 0, wide, ROWS)!
    expect(pasted.ids).toEqual([5, 6])
    expect(pasted.circuit.wires.at(-1)).toEqual({ src: 5, srcPort: 'out', dst: 6, dstPort: 'take', w: 1 })
    expect(pasted.circuit.nodes.at(-1)).toMatchObject({ kind: 'memory', gx: 7, gy: 1 })
  })

  it('하나라도 놓을 수 없으면 전부 놓지 않는다', () => {
    const c = sample()
    const clip = copyNodes(c, [3, 4])
    expect(pasteNodes(c, clip, 4, 1, COLS, ROWS)).not.toBeNull()
    expect(pasteNodes(c, clip, 4, 2, COLS, ROWS)).toBeNull()
    expect(pasteNodes(c, clip, 2, 0, COLS, ROWS)).toBeNull()
  })

  it('빈 조각은 아무것도 놓지 않는다', () => {
    const c = sample()
    expect(copyNodes(c, [1])).toEqual({ nodes: [], wires: [] })
    expect(pasteNodes(c, copyNodes(c, []), 0, 0, COLS, ROWS)).toEqual({ circuit: c, ids: [] })
  })
})

describe('점수', () => {
  it('고정 장치를 빼고 블록은 펼쳐서 센다', () => {
    expect(score(emptyCircuit())).toEqual({ neurons: 0, synapses: 0 })
    expect(score(sample())).toEqual({ neurons: 1 + 17, synapses: 3 + 26 })
  })
})
