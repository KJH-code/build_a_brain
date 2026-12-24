import { describe, expect, it } from 'vitest'
import { Sim } from './sim.ts'
import { runTrace } from './trace.ts'
import type { Net, NetNeuron, Synapse } from './types.ts'

const net = (neurons: [NetNeuron['kind'], number?][], synapses: [number, number, 1 | -1][]): Net => ({
  neurons: neurons.map(([kind, seed = 0], i) => ({ id: i + 1, kind, seed, label: `n${i + 1}` })),
  synapses: synapses.map(([src, dst, w]): Synapse => ({ src, dst, w })),
})

describe('Sim', () => {
  it('빈 회로도 돈다', () => {
    const sim = new Sim(net([], []))
    sim.step()
    expect(sim.tick).toBe(1)
    expect(sim.frame()).toEqual({ fired: [], pot: [], count: [], recv: [] })
  })

  it('input 은 한 틱에 여러 발이 와도 한 발만 내고 막전위를 남기지 않는다', () => {
    const sim = new Sim(net([['input']], []))
    sim.inject(1)
    sim.inject(1)
    sim.step()
    expect(sim.frame()).toMatchObject({ fired: [true], pot: [0] })
    sim.step()
    expect(sim.frame().fired).toEqual([false])
  })

  it('tonic 은 reset 직후부터 매 틱 발화한다', () => {
    const { initial, frames } = runTrace(net([['tonic']], []), {}, 2)
    expect([initial, ...frames].map((f) => f.fired[0])).toEqual([true, true, true, true])
  })

  it('output 은 순량이 양수일 때만 센다', () => {
    const { frames } = runTrace(net([['tonic'], ['tonic'], ['tonic'], ['output'], ['output']], [
      [1, 4, 1], [2, 4, 1], [3, 4, -1], [1, 5, -1],
    ]), {}, 2)
    expect(frames.map((f) => f.recv.slice(3))).toEqual([[1, -1], [1, -1], [1, -1]])
    expect(frames[2].count.slice(3)).toEqual([3, 0])
  })

  it('씨앗은 reset 때 한 발을 쓰고 나머지를 이어서 쓴다', () => {
    const { initial, frames } = runTrace(net([['neuron', 3]], []), {}, 2)
    expect(initial).toMatchObject({ fired: [true], pot: [2] })
    expect(frames.map((f) => f.fired[0])).toEqual([true, true, false])
  })

  it('막전위는 0 아래로 내려가지 않는다', () => {
    const { frames } = runTrace(net([['tonic'], ['neuron']], [[1, 2, -1]]), {}, 3)
    expect(frames[3].pot[1]).toBe(0)
  })

  it('없는 id 의 주입과 시냅스는 무시한다', () => {
    const sim = new Sim(net([['neuron']], [[1, 9, 1], [9, 1, 1]]))
    sim.inject(9)
    sim.step()
    expect(sim.frame().fired).toEqual([false])
  })

  it('frame 은 복사본이고, reset 은 쌓인 주입을 버린다', () => {
    const sim = new Sim(net([['neuron']], []))
    sim.frame().pot[0] = 5
    sim.inject(1)
    sim.reset()
    sim.step()
    expect(sim.frame()).toMatchObject({ fired: [false], pot: [0] })
  })
})

describe('runTrace', () => {
  it('end 틱까지 포함한다. 같은 틱이 겹쳐 적혀도 한 발이다', () => {
    const { frames } = runTrace(net([['input'], ['output']], [[1, 2, 1]]), { n1: [0, 0, 3] }, 4)
    expect(frames).toHaveLength(5)
    expect(frames.map((f) => f.recv[1])).toEqual([0, 1, 0, 0, 1])
  })

  it('이름이 없는 입력은 무시한다', () => {
    expect(runTrace(net([['input']], []), { nobody: [0] }, 0).frames[0].fired).toEqual([false])
  })
})
