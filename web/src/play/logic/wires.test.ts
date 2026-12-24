import { describe, expect, it } from 'vitest'
import { addNode, connect, emptyCircuit } from '../../core/circuit.ts'
import type { Circuit, InPort, NodeKind, OutPort } from '../../core/types.ts'
import { bodyDistance, center, dendrites, dist, flippedDelays, portAt } from './geometry.ts'
import { pick } from './pick.ts'
import { routeWires } from './wires.ts'

type Part = [NodeKind, number, number]
type Link = [number, OutPort, number, InPort]

function build(parts: Part[], links: Link[] = []): Circuit {
  let c = emptyCircuit()
  for (const [kind, gx, gy] of parts) c = addNode(c, { kind, gx, gy }, 24, 14)!.circuit
  for (const link of links) c = connect(c, ...link)!
  return c
}

describe('선의 경로', () => {
  it('이웃한 칸을 어느 방향으로 이어도 끝이 도착 노드를 향한다', () => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [3, 0]]) {
      for (const both of [false, true]) {
        const c = build([['neuron', 5, 5], ['neuron', 5 + dx, 5 + dy]], both ? [[1, 'out', 2, 'in'], [2, 'out', 1, 'in']] : [[1, 'out', 2, 'in']])
        const { curve, angle } = routeWires(c)[0]
        const to = center(c.nodes[1])
        const toward = Math.atan2(to.y - curve.p3.y, to.x - curve.p3.x)
        expect(Math.cos(toward - (angle * Math.PI) / 180)).toBeGreaterThan(0.95)
      }
    }
  })

  it('가운데 있는 노드를 피해 돌아가고, 같은 회로면 결과가 같다', () => {
    const c = build([['neuron', 0, 2], ['neuron', 1, 2], ['neuron', 2, 2], ['neuron', 3, 2]], [[1, 'out', 4, 'in']])
    const [shape] = routeWires(c)
    for (const n of c.nodes.slice(1, 3)) {
      expect(Math.min(...shape.samples.map((p) => bodyDistance(n, p)))).toBeGreaterThan(4)
    }
    expect(routeWires(structuredClone(c))).toEqual([shape])
  })

  it('반대 방향 두 선은 갈라져서 따로 눌린다', () => {
    const c = build([['neuron', 0, 0], ['neuron', 4, 0]], [[1, 'out', 2, 'in'], [2, 'out', 1, 'in']])
    const shapes = routeWires(c)
    const mid = shapes.map((s) => s.samples[Math.floor(s.samples.length / 2)])
    expect(dist(mid[0], mid[1])).toBeGreaterThan(20)
    mid.forEach((p, index) => {
      expect(pick(c, shapes, p, { scale: 1, touch: true, placing: null })).toEqual({ kind: 'wire', index })
    })
  })

  it('기억의 자기 되먹임과 앞 블록으로 돌아가는 선은 몸통을 지나지 않는다', () => {
    const out: OutPort[] = ['some', 'none']
    const into: InPort[] = ['in', 'take']
    for (const from of out) {
      for (const to of into) {
        for (const [gx, gy] of [[6, 5], [9, 5], [6, 8], [9, 2]]) {
          const c = build([['memory', 3, 5], ['memory', gx, gy]], [[1, from, 1, to], [2, from, 1, to]])
          for (const [i, shape] of routeWires(c).entries()) {
            const ends = [portAt(c.nodes[i], from, false), portAt(c.nodes[0], to, false)]
            const inner = shape.samples.filter((p) => ends.every((e) => dist(p, e) > 16))
            for (const n of c.nodes) {
              const near = Math.min(...inner.map((p) => bodyDistance(n, p)))
              expect.soft(near, `${from}>${to} (${gx},${gy}) 선 ${i} 노드 ${n.id}: ${shape.path}`).toBeGreaterThan(0)
            }
          }
        }
      }
    }
  })

  it('자기 고리는 뉴런 위쪽에 있다', () => {
    const c = build([['neuron', 2, 2]], [[1, 'out', 1, 'in']])
    const [shape] = routeWires(c)
    const top = Math.min(...shape.samples.map((p) => p.y))
    expect(top).toBeLessThan(center(c.nodes[0]).y - 40)
  })

  it('지연선은 이웃이 놓인 쪽으로 흐른다', () => {
    const c = build([['neuron', 5, 0], ['delay', 3, 0], ['neuron', 1, 0]], [[1, 'out', 2, 'in'], [2, 'out', 3, 'in']])
    expect([...flippedDelays(c)]).toEqual([2])
    expect(flippedDelays(build([['delay', 3, 0]])).size).toBe(0)
  })

  it('빈 회로도 그린다. 가지돌기는 번호로만 정해진다', () => {
    expect(routeWires(emptyCircuit())).toEqual([])
    expect(dendrites(7)).toBe(dendrites(7))
    expect(dendrites(7)).not.toBe(dendrites(8))
  })
})

describe('누른 자리 고르기', () => {
  const placing = { cols: 24, rows: 14 }
  it('가까운 빈 칸의 가운데를 누르면 옆 노드가 아니라 칸이다', () => {
    const c = build([['neuron', 2, 2]])
    const target = pick(c, [], { x: 3.5 * 80, y: 2.5 * 80 }, { scale: 0.43, touch: true, placing })
    expect(target).toEqual({ kind: 'cell', gx: 3, gy: 2 })
  })
  it('노드 가까이면 테두리 밖이어도 노드다', () => {
    const c = build([['neuron', 2, 2]])
    const near = { x: 2.5 * 80 + 34, y: 2.5 * 80 }
    expect(pick(c, [], near, { scale: 1, touch: true, placing })).toEqual({ kind: 'node', id: 1 })
    expect(pick(c, [], near, { scale: 1, touch: false, placing: null })).toEqual({ kind: 'none' })
  })
  it('노드와 선이 겹치면 노드가 먼저다', () => {
    const c = build([['neuron', 0, 0], ['neuron', 3, 0]], [[1, 'out', 2, 'in']])
    const shapes = routeWires(c)
    expect(pick(c, shapes, { x: 40 + 23, y: 40 }, { scale: 1, touch: false, placing: null })).toEqual({ kind: 'node', id: 1 })
    expect(pick(c, shapes, { x: 160, y: 44 }, { scale: 1, touch: false, placing: null })).toEqual({ kind: 'wire', index: 0 })
  })
})
