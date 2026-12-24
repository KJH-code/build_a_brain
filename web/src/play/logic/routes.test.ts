import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { addNode, connect, emptyCircuit } from '../../core/circuit.ts'
import type { Circuit, NodeKind } from '../../core/types.ts'
import { LEVELS } from '../../levels/index.ts'
import { routeWires, wireKey } from './wires.ts'

const digest = (c: Circuit) => {
  const lines = routeWires(c).map((s, i) => `${wireKey(c.wires[i])} ${s.path} ${s.angle}`)
  return createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12)
}

/** 씨앗 하나로 정해지는 회로. 칸 위의 노드와 그 사이의 선 */
function scattered(kindOf: (i: number) => NodeKind, nodes: number, wires: number, cols: number, rows: number): Circuit {
  let h = 12345
  const next = (n: number) => {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) + 0x6d2b79f5
    return ((h >>> 5) % n + n) % n
  }
  let c = emptyCircuit()
  for (let i = 0; c.nodes.length < nodes && i < nodes * 40; i++) {
    c = addNode(c, { kind: kindOf(c.nodes.length), gx: next(cols), gy: next(rows), length: 2 + (i % 15) }, cols, rows)?.circuit ?? c
  }
  for (let i = 0; c.wires.length < wires && i < wires * 40; i++) {
    const [a, b] = [c.nodes[next(c.nodes.length)], c.nodes[next(c.nodes.length)]]
    c = connect(c, a.id, a.kind === 'memory' ? (i % 2 ? 'some' : 'none') : 'out', b.id, b.kind === 'memory' && i % 3 ? 'take' : 'in', i % 4 ? 1 : -1) ?? c
  }
  return c
}
const mixed = (i: number): NodeKind => (i % 9 === 0 ? 'memory' : i % 4 === 0 ? 'delay' : 'neuron')
const medium = () => scattered(mixed, 100, 200, 24, 14)
const heavy = () => scattered(() => 'delay', 400, 2000, 20, 20)

describe('선 경로는 그대로다', () => {
  it('레벨 참조 해답', () => {
    expect(Object.fromEntries(LEVELS.map((lv) => [lv.id, digest(lv.reference)]))).toMatchInlineSnapshot(`
      {
        "1-1": "4d588d809e35",
        "1-2": "4791bd30a037",
        "1-3": "6177ccb6738f",
        "2-1": "cb30be4d7798",
        "2-2": "381697aaff26",
        "2-3": "ff4ca2927d07",
        "3-1": "f151fa856b53",
        "3-2": "a018e823fb18",
        "4-1": "b11b775a577a",
        "4-2": "3e16e44394dd",
        "4-3": "5ab4d38a1907",
        "4-4": "dcd80b5e3a2f",
        "4-5": "ed4b2cb42b20",
        "4-6": "1cb430fa71cb",
        "5-1": "e5393fc360e9",
        "5-2": "74f6cda2d352",
        "5-3": "4e1b34d470b3",
        "5-4": "673a57b8d814",
        "5-5": "3877875ceee5",
      }
    `)
  })
  it('노드 100개, 선 200개와 가장 큰 회로', () => {
    expect([medium(), heavy()].map((c) => [c.nodes.length, c.wires.length])).toEqual([[100, 200], [400, 2000]])
    expect(digest(medium())).toMatchInlineSnapshot(`"c81ba9393ca5"`)
    expect(digest(heavy())).toMatchInlineSnapshot(`"0c2f6f6a1b45"`)
  })

  it('노드와 선의 순서가 달라도 같은 선은 같은 경로다', () => {
    const c = medium()
    const paths = (x: Circuit) => routeWires(x).map((s, i) => `${wireKey(x.wires[i])} ${s.path}`).sort()
    expect(paths({ ...c, nodes: c.nodes.toReversed(), wires: c.wires.toReversed() })).toEqual(paths(c))
  })
})

it('성글게 흩어진 회로도 좌표 끝까지 그린다', () => {
  let c = emptyCircuit()
  for (const [gx, gy] of [[0, 0], [998, 998], [500, 499]]) c = addNode(c, { kind: 'memory', gx, gy }, 1000, 1000)!.circuit
  c = connect(c, 2, 'some', 1, 'take')!
  expect(routeWires(c)).toHaveLength(1)
})

it('가장 큰 회로도 편집할 때마다 다시 계산할 만큼 빠르다', () => {
  const c = heavy()
  routeWires({ ...c })
  const start = performance.now()
  routeWires({ ...c })
  expect(performance.now() - start).toBeLessThan(1000)
})
