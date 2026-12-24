import type { Frame, Net, NetNeuron, Synapse } from './types.ts'

/**
 * 원시 회로 엔진. lab.py 의 Sim 과 틱 단위로 같다.
 * 상태는 전부 정수이고, 배열 순서 = Net.neurons 순서(슬롯)다.
 */
export class Sim {
  tick = 0
  private readonly neurons: NetNeuron[]
  private readonly slot: Map<number, number>
  /** src, dst 를 슬롯으로 바꾼 시냅스 */
  private readonly synapses: Synapse[] = []
  private fired: boolean[] = []
  private pot: number[] = []
  private count: number[] = []
  private recv: number[] = []
  /** 다음 step 에 더할 주입량 */
  private pending: number[] = []

  constructor(net: Net) {
    this.neurons = net.neurons
    this.slot = slotsOf(net)
    for (const { src, dst, w } of net.synapses) {
      const s = this.slot.get(src)
      const d = this.slot.get(dst)
      if (s !== undefined && d !== undefined) this.synapses.push({ src: s, dst: d, w })
    }
    this.reset()
  }

  reset(): void {
    this.tick = 0
    this.pot = this.neurons.map((n) => n.seed)
    this.count = this.neurons.map(() => 0)
    this.recv = this.neurons.map(() => 0)
    this.pending = this.neurons.map(() => 0)
    this.fired = this.neurons.map((n, i) => {
      if (n.kind === 'tonic') return true
      if (n.kind !== 'neuron' || n.seed < 1) return false
      this.pot[i] -= 1
      return true
    })
  }

  /** 다음 step 에서 이 뉴런에 스파이크 1발을 넣는다. 없는 id 는 무시한다. */
  inject(id: number): void {
    const i = this.slot.get(id)
    if (i !== undefined) this.pending[i] += 1
  }

  step(): void {
    const delta = this.pending
    for (const { src, dst, w } of this.synapses) {
      if (this.fired[src]) delta[dst] += w
    }
    this.pending = this.neurons.map(() => 0)

    this.fired = this.neurons.map((n, i) => {
      const d = delta[i]
      switch (n.kind) {
        case 'output':
          this.recv[i] = d
          if (d > 0) this.count[i] += d
          return false
        case 'tonic':
          return true
        case 'input':
          return d > 0
        case 'neuron': {
          const pot = Math.max(0, this.pot[i] + d)
          this.pot[i] = pot >= 1 ? pot - 1 : pot
          return pot >= 1
        }
      }
    })
    this.tick += 1
  }

  /** 지금 상태의 복사본 */
  frame(): Frame {
    return {
      fired: [...this.fired],
      pot: [...this.pot],
      count: [...this.count],
      recv: [...this.recv],
    }
  }
}

/** 원시 뉴런 id -> 슬롯 */
export function slotsOf(net: Net): Map<number, number> {
  return new Map(net.neurons.map((n, i) => [n.id, i]))
}
