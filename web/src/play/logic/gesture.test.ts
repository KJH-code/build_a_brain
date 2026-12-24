import { describe, expect, it } from 'vitest'
import { emptyCircuit } from '../../core/circuit.ts'
import type { Circuit } from '../../core/types.ts'
import { type EditorAction, type EditorState, type Tool, reduceEditor, startEditor } from './editor.ts'
import { type GestureContext, type Hand, type Outcome, type Pointer, REST, pointerCancel, pointerDown, pointerMove, pointerUp } from './gesture.ts'
import { type View, clampView, fitView, toScreen, toWorld, zoomAt } from './view.ts'
import { routeWires } from './wires.ts'
import { cellCenter } from './geometry.ts'

const SIZE = { w: 640, h: 480 }

/** 화면 없이 손동작을 돌려 보는 판 */
class Rig {
  editor: EditorState
  hand: Hand = REST
  view: View = { scale: 1, x: 0, y: 0 }
  fired: number[] = []
  live = false
  touch: boolean
  constructor(circuit: Circuit, tool: Tool, touch = false) {
    this.editor = { ...startEditor({ cols: 8, rows: 6, titles: {}, parts: ['neuron', 'input', 'output'] }, circuit), tool }
    this.touch = touch
  }
  do(...actions: EditorAction[]) { this.editor = actions.reduce(reduceEditor, this.editor); return this }
  private take({ hand, effects }: Outcome) {
    this.hand = hand
    for (const e of effects) {
      if (e.type === 'edit') this.do(e.action)
      else if (e.type === 'view') this.view = e.view
      else this.fired.push(e.id)
    }
  }
  private get ctx(): GestureContext {
    return { editor: this.editor, shapes: routeWires(this.editor.circuit), view: this.view, size: SIZE, live: this.live }
  }
  at(gx: number, gy: number, id = 1, button = 0): Pointer {
    return { id, at: toScreen(this.view, cellCenter(gx, gy)), touch: this.touch, button, extend: false }
  }
  down(p: Pointer) { this.take(pointerDown(this.hand, this.ctx, p)); return this }
  move(p: Pointer) { this.take(pointerMove(this.hand, this.ctx, p)); return this }
  up(p: Pointer) { this.take(pointerUp(this.hand, this.ctx, p)); return this }
  tap(gx: number, gy: number, button = 0) { const p = this.at(gx, gy, 1, button); return this.down(p).up(p) }
  drag(...cells: [number, number][]) {
    this.down(this.at(...cells[0]))
    for (const cell of cells.slice(1)) this.move(this.at(...cell))
    return this.up(this.at(...cells.at(-1)!))
  }
}

const pair = () => new Rig(emptyCircuit(), 'neuron').tap(1, 1).tap(4, 1)

describe('손동작', () => {
  it('누르면 놓고, 끌면 잇고, 노드를 누르면 고른다', () => {
    const rig = pair().drag([1, 1], [3, 1], [4, 1])
    expect(rig.editor.circuit.wires).toMatchObject([{ src: 1, dst: 2, w: 1 }])
    expect(rig.tap(4, 1).editor.selection).toEqual([2])
    expect(rig.tap(2.5, 1).editor.circuit.wires[0].w).toBe(-1)
  })

  it('나갔다가 돌아와 놓아야 자기 고리다', () => {
    expect(pair().drag([1, 1], [1.2, 1], [1, 1]).editor.circuit.wires).toEqual([])
    expect(pair().drag([1, 1], [1, 2], [1, 1]).editor.circuit.wires).toMatchObject([{ src: 1, dst: 1 }])
  })

  it('고르기 도구: 고른 것을 끌면 옮기고, 아니면 잇는다. 빈 곳은 영역 선택이다', () => {
    const rig = pair().do({ type: 'tool', tool: 'select' })
    rig.drag([1, 1], [4, 1])
    expect(rig.editor.circuit.wires).toHaveLength(1)
    rig.tap(1, 1).drag([1, 1], [1, 3])
    expect(rig.editor.circuit.nodes[0]).toMatchObject({ gx: 1, gy: 3 })
    rig.drag([0, 0], [5, 4])
    expect(rig.editor.selection).toEqual([1, 2])
    rig.drag([1, 3], [1, 2])
    expect(rig.editor.circuit.nodes.map((n) => [n.gx, n.gy])).toEqual([[1, 2], [4, 0]])
    rig.drag([1, 2], [1, 1])
    expect(rig.editor.notice?.text).toBe('거기에는 자리가 없어요')
  })

  it('옮기기를 누르고 빈 칸을 누르면 그리로 간다', () => {
    const rig = pair().tap(1, 1).do({ type: 'moving', on: true }).tap(6, 4)
    expect(rig.editor.circuit.nodes).toHaveLength(2)
    expect(rig.editor.circuit.nodes[0]).toMatchObject({ gx: 6, gy: 4 })
    expect(rig.editor.moving).toBe(false)
  })

  it('문질러 지운 것은 한 번에 되돌아온다. 오른쪽 버튼도 지운다', () => {
    const rig = pair().drag([1, 1], [4, 1]).do({ type: 'tool', tool: 'erase' }).drag([0, 1], [5, 1])
    expect(rig.editor.circuit.nodes).toEqual([])
    expect(rig.do({ type: 'undo' }).editor.circuit.wires).toHaveLength(1)
    rig.do({ type: 'tool', tool: 'neuron' }).tap(1, 1, 2)
    expect(rig.editor.circuit.nodes.map((n) => n.id)).toEqual([2])
  })

  it('두 손가락은 놓거나 지우지 않고 확대한다', () => {
    for (const tool of ['neuron', 'erase'] as const) {
      const rig = new Rig(pair().editor.circuit, tool, true)
      rig.view = fitView(SIZE, 8, 6)
      const before = rig.view.scale
      rig.down(rig.at(1, 1, 1)).down(rig.at(3, 1, 2)).move(rig.at(6, 1, 2))
      expect(rig.view.scale).toBeGreaterThan(before * 1.5)
      rig.up(rig.at(1, 1, 1)).move(rig.at(5, 3, 2)).up(rig.at(5, 3, 2))
      expect(rig.editor.circuit.nodes).toHaveLength(2)
      expect(rig.hand.gesture.kind).toBe('idle')
    }
  })

  it('재생 중인 자유 편집기에서만 입력을 누르면 쏜다', () => {
    const rig = new Rig(emptyCircuit(), 'input').tap(2, 2)
    rig.tap(2, 2)
    expect([rig.fired, rig.editor.selection]).toEqual([[], [1]])
    rig.live = true
    rig.tap(2, 2)
    expect(rig.fired).toEqual([1])
  })

  it('누르는 동안 되돌리면, 사라진 선이나 노드에는 아무 일도 하지 않는다', () => {
    // 선: 누를 때의 그 선이 없어졌다. 다른 선이 대신 바뀌어서도 안 된다
    const wires = pair().drag([1, 1], [4, 1])
    wires.down(wires.at(2.5, 1)).do({ type: 'undo' })
    wires.up(wires.at(2.5, 1))
    expect(wires.editor.circuit.wires).toEqual([])
    expect(wires.hand.gesture.kind).toBe('idle')

    const other = pair().drag([1, 1], [4, 1]).drag([4, 1], [4, 3], [4, 1])
    other.down(other.at(2.5, 1)).do({ type: 'erase', nodes: [], wires: ['1.out>2.in'] })
    other.up(other.at(2.5, 1))
    expect(other.editor.circuit.wires).toMatchObject([{ src: 2, dst: 2, w: 1 }])

    // 노드 누르기: 없는 노드가 골라지지 않는다
    const node = pair()
    node.down(node.at(4, 1)).do({ type: 'undo' })
    node.up(node.at(4, 1))
    expect(node.editor.selection).toEqual([])

    // 끌기 시작: 없는 노드에서 영역 선택이나 판 옮기기로 바뀌지 않는다
    const drag = pair()
    const view = drag.view
    drag.down(drag.at(4, 1)).do({ type: 'undo' })
    drag.move(drag.at(6, 3))
    expect(drag.hand.gesture.kind).toBe('spent')
    expect(drag.view).toEqual(view)
    drag.up(drag.at(6, 3))

    // 잇기: 출발이나 도착이 없어지면 말없이 끝난다
    for (const [from, to] of [[4, 1], [1, 4]]) {
      const wire = pair()
      wire.down(wire.at(from, 1)).move(wire.at(2.5, 1)).move(wire.at(to, 1)).do({ type: 'undo' })
      wire.up(wire.at(to, 1))
      expect([wire.editor.circuit.wires, wire.editor.notice]).toEqual([[], null])
    }
  })

  it('옮기는 동안 그 노드가 되돌아가면 옮기지 않는다', () => {
    const rig = pair().do({ type: 'tool', tool: 'select' }).tap(1, 1).drag([1, 1], [1, 3])
    rig.down(rig.at(1, 3)).move(rig.at(2, 3)).move(rig.at(6, 3)).do({ type: 'undo' })
    rig.up(rig.at(6, 3))
    expect(rig.editor.circuit.nodes[0]).toMatchObject({ gx: 1, gy: 1 })
    const gone = pair().do({ type: 'tool', tool: 'select' }).tap(4, 1)
    gone.down(gone.at(4, 1)).move(gone.at(5, 3)).do({ type: 'undo' })
    gone.up(gone.at(5, 3))
    expect(gone.editor.notice).toBe(null)
  })

  it('옮기기를 누른 상태가 풀리면 뗄 때 새 부품이 놓이지 않는다', () => {
    const rig = pair().tap(1, 1).do({ type: 'moving', on: true })
    rig.down(rig.at(6, 4)).do({ type: 'undo' })
    rig.up(rig.at(6, 4))
    expect(rig.editor.circuit.nodes).toHaveLength(1)
  })

  it('지우개를 문지르는 동안 되돌려도 남은 것만 지운다', () => {
    const rig = pair().drag([1, 1], [4, 1]).do({ type: 'tool', tool: 'erase' })
    rig.down(rig.at(2.5, 2)).move(rig.at(2.5, 1.4)).do({ type: 'undo' })
    rig.move(rig.at(2.5, 0)).up(rig.at(2.5, 0))
    expect(rig.editor.circuit.nodes).toHaveLength(2)
    expect(rig.hand.gesture.kind).toBe('idle')
  })

  it('취소하면 아무 일도 일어나지 않는다', () => {
    const rig = pair()
    rig.down(rig.at(1, 1)).move(rig.at(4, 1))
    rig.hand = pointerCancel(rig.hand, null)
    rig.up(rig.at(4, 1))
    expect(rig.editor.circuit.wires).toEqual([])
    expect(rig.hand.gesture.kind).toBe('idle')
  })
})

describe('화면 변환', () => {
  it('확대해도 붙잡은 점은 제자리다', () => {
    const v = fitView(SIZE, 8, 6)
    const at = { x: 300, y: 200 }
    const z = zoomAt(v, at, 2, SIZE, 8, 6)
    expect(z.scale).toBeCloseTo(v.scale * 2)
    expect(toWorld(z, at).x).toBeCloseTo(toWorld(v, at).x)
  })
  it('배율과 위치에 한계가 있고, 크기가 0 이어도 숫자가 깨지지 않는다', () => {
    const far = clampView({ scale: 99, x: 1e6, y: -1e6 }, SIZE, 8, 6)
    expect(far.scale).toBe(3)
    expect(far.x).toBeLessThanOrEqual(SIZE.w)
    expect(Object.values(fitView({ w: 0, h: 0 }, 8, 6)).every(Number.isFinite)).toBe(true)
  })
})
