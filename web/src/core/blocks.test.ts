import { readFileSync } from 'node:fs'
import { describe, expect, it, test } from 'vitest'
import { addNode, connect, emptyCircuit, score } from './circuit.ts'
import { expand } from './expand.ts'
import { memoryValue, runTrace } from './trace.ts'
import type { Circuit, InPort, Net, NodeKind, OutPort } from './types.ts'

const SIZE = 20

/** 한 줄에 하나씩 놓은 회로. 노드 id 는 1 부터 순서대로다. */
function circuitOf(
  nodes: { kind: NodeKind; label?: string; length?: number }[],
  wires: [number, OutPort, number, InPort][],
): Circuit {
  let c = emptyCircuit()
  nodes.forEach((n, i) => { c = addNode(c, { ...n, gx: 0, gy: i * 2 }, SIZE, SIZE)!.circuit })
  for (const [src, srcPort, dst, dstPort] of wires) c = connect(c, src, srcPort, dst, dstPort)!
  return c
}

const range = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + i)

describe('delay', () => {
  test.each(range(15, 2))('길이 %i 는 정확히 그만큼 늦춘다', (k) => {
    const c = circuitOf(
      [{ kind: 'input', label: 'a' }, { kind: 'delay', length: k }, { kind: 'output' }],
      [[1, 'out', 2, 'in'], [2, 'out', 3, 'in']],
    )
    const { net, map } = expand(c)
    expect(map.get(2)!.all).toHaveLength(k)
    expect(score({ ...c, wires: [] })).toEqual({ neurons: k + 2, synapses: k - 1 })

    const pulses = [1, 2, 5]
    const { frames, slot } = runTrace(net, { a: pulses }, 30)
    const out = slot.get(map.get(2)!.out.out!)!
    const fired = frames.flatMap((f, t) => (f.fired[out] ? [t] : []))
    expect(fired).toEqual(pulses.map((t) => t + k))
  })
})

describe('memory', () => {
  /** 1 = 넣기, 2 = 빼기, 3 = 기억 */
  const board = circuitOf(
    [{ kind: 'input', label: 'put' }, { kind: 'input', label: 'take' }, { kind: 'memory' }],
    [[1, 'out', 3, 'in'], [2, 'out', 3, 'take']],
  )

  function run(c: Circuit, inputs: Record<string, number[]>, end: number) {
    const { net, map } = expand(c)
    const memory = map.get(3)!
    const trace = runTrace(net, inputs, end)
    const firedAt = (id: number) =>
      trace.frames.flatMap((f, t) => (f.fired[trace.slot.get(id)!] ? [t] : []))
    return {
      some: firedAt(memory.out.some!),
      none: firedAt(memory.out.none!),
      value: (t: number) => memoryValue(trace, memory, t),
    }
  }

  it('뉴런 17개, 시냅스 26개로 펼쳐진다', () => {
    const { net, map } = expand(circuitOf([{ kind: 'memory' }], []))
    expect(net.neurons).toHaveLength(17)
    expect(net.synapses).toHaveLength(26)
    expect(map.get(1)!.all).toEqual(net.neurons.map((n) => n.id))
    expect(map.get(1)!.ring).toHaveLength(4)
  })

  it('배선이 parts.py 의 회로와 같다', () => {
    const file = new URL('../../../unity/Tests/Fixtures/golden.json', import.meta.url)
    const { vectors } = JSON.parse(readFileSync(file, 'utf8')) as { vectors: (Net & { name: string })[] }
    const golden = vectors.find((v) => v.name === 'part/decjz_v0_ph0')!
    // 펼친 순서대로 적은 원본의 이름
    const order = ['x0', 'x1', 'x2', 'x3', 'bias', 'dz.go', 'dz.req', 'dz.kill', 'dz.zero', 'dz.nz',
      ...range(7).map((i) => `dz.w.d${i}`)]
    const { net, map } = expand(circuitOf([{ kind: 'memory' }], []))
    const wiring = ({ neurons, synapses }: Net, nameOf: (id: number) => string) => ({
      neurons: neurons.map((n) => `${nameOf(n.id)} ${n.kind} ${n.seed}`).sort(),
      synapses: synapses.map((s) => `${nameOf(s.src)} ${nameOf(s.dst)} ${s.w}`).sort(),
    })
    expect(wiring(net, (id) => order[id - 1]))
      .toEqual(wiring(golden, (id) => golden.neurons.find((n) => n.id === id)!.label))
    expect(map.get(1)!.in).toEqual({ in: 1, take: 6 })
    expect(map.get(1)!.out).toEqual({ some: 10, none: 9 })
  })

  describe.each(range(7))('값 %i', (n) => {
    test.each(range(8))('빼는 시점 %i', (phase) => {
      const at = 12 + phase
      const { some, none, value } = run(board, { put: range(n), take: [at] }, 60)
      expect(value(-1)).toBe(0)
      expect(value(at)).toBe(n)
      // go 는 take 다음 틱에 발화하고, 답은 그로부터 wait + 1 = 8틱 뒤에 나온다
      expect(some).toEqual(n > 0 ? [at + 9] : [])
      expect(none).toEqual(n > 0 ? [] : [at + 9])
      for (const t of range(60 - at - 9, at + 9)) expect(value(t)).toBe(Math.max(0, n - 1))
    })
  })

  test.each(range(8))('빈 상태에서 뺀 요청은 나중에 넣은 값을 줄이지 않는다 (시점 %i)', (phase) => {
    const at = 20 + phase
    const { some, none, value } = run(board, { put: [at, at + 1, at + 2], take: [2] }, 80)
    expect(some).toEqual([])
    expect(none).toHaveLength(1)
    expect(value(80)).toBe(3)
  })

  test.each(range(7))('some 을 take 로 되먹이면 값 %i 를 끝까지 비운다', (n) => {
    const loop = connect(board, 3, 'some', 3, 'take')!
    const { some, none, value } = run(loop, { put: range(n), take: [12] }, 120)
    expect(some).toHaveLength(n)
    expect(none).toHaveLength(1)
    expect(value(120)).toBe(0)
  })
})

describe('expand', () => {
  it('빈 회로는 빈 회로로 펼쳐진다', () => {
    expect(expand(emptyCircuit())).toEqual({ net: { neurons: [], synapses: [] }, map: new Map() })
  })

  it('블록을 노드 순서 그 자리에서 펼치고 단자를 이어 준다', () => {
    const c = circuitOf(
      [{ kind: 'input', label: 'a' }, { kind: 'delay', length: 3 }, { kind: 'output', label: 'b' }],
      [[1, 'out', 2, 'in'], [2, 'out', 3, 'in']],
    )
    const { net, map } = expand(c)
    expect(net.neurons.map((n) => [n.id, n.kind, n.label])).toEqual([
      [1, 'input', 'a'], [2, 'neuron', ''], [3, 'neuron', ''], [4, 'neuron', ''], [5, 'output', 'b'],
    ])
    expect(net.synapses.map((s) => [s.src, s.dst])).toEqual([[2, 3], [3, 4], [1, 2], [4, 5]])
    expect(map.get(1)).toEqual({ in: {}, out: { out: 1 }, all: [1], ring: [] })
    expect(map.get(3)).toEqual({ in: { in: 5 }, out: {}, all: [5], ring: [] })
  })
})
