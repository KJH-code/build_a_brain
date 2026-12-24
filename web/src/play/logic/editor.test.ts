import { describe, expect, it } from 'vitest'
import { MAX_NODES, addNode, copyNodes, emptyCircuit, newBoard } from '../../core/circuit.ts'
import { findLevel } from '../../levels/index.ts'
import { type EditorAction, type EditorConfig, type EditorState, reduceEditor, startEditor } from './editor.ts'
import { titlesOf } from './names.ts'

const level = findLevel('1-1')!
const config: EditorConfig = { cols: level.cols, rows: level.rows, titles: titlesOf(level), parts: ['neuron', 'seed'] }
const start = () => startEditor(config, newBoard(level))
const run = (s: EditorState, ...actions: EditorAction[]) => actions.reduce(reduceEditor, s)
const link = (src: number, dst: number): EditorAction => ({ type: 'connect', src, srcPort: 'out', dst, dstPort: 'in' })

describe('편집', () => {
  it('놓고 잇고 되돌리고 다시 한다', () => {
    const s = run(start(), { type: 'place', gx: 2, gy: 1 }, link(1, 3), link(3, 2))
    expect(s.circuit.wires).toHaveLength(2)
    const back = run(s, { type: 'undo' }, { type: 'undo' }, { type: 'undo' })
    expect(back.circuit).toEqual(newBoard(level))
    expect(reduceEditor(back, { type: 'undo' })).toBe(back)
    const again = run(back, { type: 'redo' }, { type: 'redo' }, { type: 'redo' })
    expect(again.circuit).toEqual(s.circuit)
    expect(run(back, { type: 'place', gx: 1, gy: 0 }).future).toEqual([])
  })

  it('할 수 없는 일은 이유를 말하고 기록에 남기지 않는다', () => {
    const say = (...a: EditorAction[]) => {
      const s = run(start(), ...a)
      return [s.notice?.text, s.past.length]
    }
    expect(say({ type: 'place', gx: 0, gy: 1 })).toEqual(['이미 찬 칸이에요', 0])
    expect(say({ type: 'place', gx: -1, gy: 0 })).toEqual(['판 밖에는 놓을 수 없어요', 0])
    expect(say(link(2, 1))).toEqual(['눈꺼풀에서는 선이 나갈 수 없어요', 0])
    expect(say(link(1, 1))).toEqual(['눈에는 선이 들어갈 수 없어요', 0])
    expect(say(link(1, 2), link(1, 2))).toEqual(['이미 이어져 있어요', 1])
    expect(say({ type: 'erase', nodes: [2], wires: [] })).toEqual(['눈꺼풀은 지울 수 없어요', 0])
    expect(say({ type: 'move', ids: [1], dx: 1, dy: 0 })).toEqual(['고정된 장치는 옮길 수 없어요', 0])
    expect(say({ type: 'reset', circuit: newBoard(level) })).toEqual(['이미 빈 판이에요', 0])
    expect(say({ type: 'paste', clip: null, gx: 0, gy: 0 })).toEqual(['복사한 것이 없어요', 0])
  })

  it('한 획으로 지운 것은 한 번에 되돌아온다', () => {
    const s = run(start(), { type: 'place', gx: 1, gy: 0 }, { type: 'place', gx: 2, gy: 0 })
    const wiped = run(s, { type: 'erase', nodes: [3], wires: [], stroke: 1 }, { type: 'erase', nodes: [4], wires: [], stroke: 1 })
    expect(wiped.circuit.nodes).toHaveLength(2)
    expect(reduceEditor(wiped, { type: 'undo' }).circuit).toEqual(s.circuit)
  })

  it('씨앗은 0..9 를 넘지 않고, 끝에서는 기록이 늘지 않는다', () => {
    const s = run(start(), { type: 'tool', tool: 'seed' }, { type: 'place', gx: 2, gy: 1 }, { type: 'seed', id: 3, seed: 9 })
    expect(s.circuit.nodes[2].seed).toBe(9)
    expect(reduceEditor(s, { type: 'seed', id: 3, seed: 10 })).toBe(s)
  })

  it('비우기를 되돌릴 수 있고 번호를 다시 쓰지 않는다', () => {
    const s = run(start(), { type: 'place', gx: 2, gy: 1 }, { type: 'reset', circuit: newBoard(level) })
    expect(s.circuit.nodes).toHaveLength(2)
    expect(run(s, { type: 'place', gx: 2, gy: 1 }).circuit.nodes[2].id).toBe(4)
    expect(run(s, { type: 'undo' }).circuit.nodes).toHaveLength(3)
  })

  it('복제는 가장 가까운 빈자리에 놓이고, 자리가 없으면 말한다', () => {
    let s = run(start(), { type: 'place', gx: 2, gy: 1 }, { type: 'select', ids: [3] }, { type: 'duplicate' })
    expect(s.circuit.nodes[3]).toMatchObject({ gx: 2, gy: 0 })
    expect(s.selection).toEqual([4])
    for (let i = 0; i < 20; i++) s = reduceEditor(s, { type: 'duplicate' })
    expect(s.circuit.nodes).toHaveLength(15)
    expect(s.notice?.text).toBe('붙여넣을 빈자리가 없어요')
  })

  it('이 레벨에 없는 부품은 붙이지 못한다', () => {
    const paste = (kind: 'memory' | 'input' | 'neuron', seed: number, parts: EditorConfig['parts']) => {
      const from = addNode(emptyCircuit(), { kind, gx: 0, gy: 0, seed }, 5, 5)!
      const clip = copyNodes(from.circuit, [from.id])
      return reduceEditor(startEditor({ ...config, parts }, newBoard(level)), { type: 'paste', clip, gx: 2, gy: 1 })
    }
    expect(paste('memory', 0, ['neuron']).notice?.text).toBe('여기서는 기억을 쓸 수 없어요')
    expect(paste('input', 0, ['neuron', 'seed']).notice?.text).toBe('여기서는 입력을 쓸 수 없어요')
    expect(paste('neuron', 2, ['neuron']).notice?.text).toBe('여기서는 씨앗을 쓸 수 없어요')
    expect(paste('neuron', 2, ['neuron', 'seed']).circuit.nodes).toHaveLength(3)
  })

  it('장치 이름은 비울 수 없고 40자까지다. 기본 이름은 빈 번호를 쓴다', () => {
    let s = startEditor({ cols: 24, rows: 20, titles: {}, parts: ['input'] }, emptyCircuit())
    s = run(s, { type: 'place', gx: 0, gy: 0 }, { type: 'place', gx: 1, gy: 0 }, { type: 'erase', nodes: [1], wires: [] }, { type: 'place', gx: 2, gy: 0 })
    expect(s.circuit.nodes.map((n) => n.label)).toEqual(['입력 2', '입력 1'])
    expect(reduceEditor(s, { type: 'rename', id: 2, label: '  ' })).toBe(s)
    expect(reduceEditor(s, { type: 'rename', id: 2, label: '가'.repeat(50) }).circuit.nodes[0].label).toHaveLength(40)
    for (let i = 0; i < 480; i++) s = reduceEditor(s, { type: 'place', gx: i % 24, gy: Math.floor(i / 24) })
    expect(s.circuit.nodes).toHaveLength(MAX_NODES)
    expect(s.notice?.text).toBe('부품은 400개까지 놓을 수 있어요')
  })
})
