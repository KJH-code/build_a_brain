import type { Circuit, CircuitNode, Expanded, Frame, NodeMap, Trace } from '../../core/types.ts'
import { Sim, slotsOf } from '../../core/sim.ts'
import { expand } from '../../core/expand.ts'

/** 재생할 수 있는 기록. 틱 -1 은 0틱을 처리하기 전의 시작 상태다. */
export interface Recording {
  readonly map: Map<number, NodeMap>
  readonly slot: Map<number, number>
  /** 볼 수 있는 가장 앞 틱과 마지막 틱 */
  readonly first: number
  readonly last: number
  /** t 틱을 처리한 직후의 상태. 범위 밖이면 가까운 끝 */
  frame(t: number): Frame
  /** 이 틱까지 출력이 받은 수. 레벨에서는 관찰 창 안에서만 센다 */
  counted(slot: number, t: number): number
  /** 다음 틱에 들어갈 신호가 있는 입력인가 */
  waiting(node: number): boolean
}

export function traceRecording({ map }: Expanded, trace: Trace, settle: number): Recording {
  const last = trace.frames.length - 1
  const frame = (t: number) => (t < 0 ? trace.initial : trace.frames[Math.min(t, last)])
  return {
    map, slot: trace.slot, first: -1, last, frame,
    counted: (slot, t) => (t < settle ? 0 : frame(t).count[slot] - frame(settle - 1).count[slot]),
    waiting: () => false,
  }
}

/** 자유 편집기의 끝없는 실행. 최근 기록만 남긴다. */
export class LiveRun implements Recording {
  static readonly KEEP = 300
  readonly map: Map<number, NodeMap>
  readonly slot: Map<number, number>
  first = -1
  last = -1
  private readonly sim: Sim
  private frames: Frame[]
  private readonly pending = new Set<number>()

  constructor(circuit: Circuit) {
    const { net, map } = expand(circuit)
    this.map = map
    this.slot = slotsOf(net)
    this.sim = new Sim(net)
    this.frames = [this.sim.frame()]
  }

  /** 다음 틱에 1발. 여러 번 눌러도 1발이다 */
  fire(node: number): void {
    this.pending.add(node)
  }

  waiting(node: number): boolean {
    return this.pending.has(node)
  }

  grow(): void {
    for (const id of this.pending) {
      const prim = this.map.get(id)?.all[0]
      if (prim !== undefined) this.sim.inject(prim)
    }
    this.pending.clear()
    this.sim.step()
    this.frames.push(this.sim.frame())
    this.last += 1
    if (this.frames.length > LiveRun.KEEP) {
      this.frames.shift()
      this.first += 1
    }
  }

  frame(t: number): Frame {
    return this.frames[Math.max(0, Math.min(this.frames.length - 1, t - this.first))]
  }

  counted(slot: number, t: number): number {
    return this.frame(t).count[slot]
  }
}

/**
 * 노드가 이 틱에 어떻게 보이는가. 같은 모습이면 같은 문자열이라 달라진 노드만 다시 그린다.
 * '발화한 자리마다 1|글자'. 글자는 막전위, 기억 값, 받은 수 가운데 그 노드에 맞는 것이다.
 */
export function liveLook(rec: Recording, node: CircuitNode, t: number): string {
  const map = rec.map.get(node.id)
  if (!map) return '|'
  const frame = rec.frame(t)
  const at = (id: number) => rec.slot.get(id)!
  const bits = (ids: number[]) => ids.map((id) => (frame.fired[at(id)] ? '1' : '0')).join('')
  switch (node.kind) {
    case 'memory':
      return `${bits(map.ring)}|${map.ring.reduce((sum, id) => sum + frame.pot[at(id)] + (frame.fired[at(id)] ? 1 : 0), 0)}`
    case 'output':
      return `${frame.recv[at(map.all[0])] > 0 ? 1 : 0}|${rec.counted(at(map.all[0]), t)}`
    case 'input':
      return `${bits(map.all)}|${rec.waiting(node.id) ? '!' : ''}`
    default: {
      const left = map.all.reduce((sum, id) => sum + frame.pot[at(id)], 0)
      return `${bits(map.all)}|${left >= 1 ? left : ''}`
    }
  }
}

/** 이 틱에 신호가 지나는 선들의 번호. 신호는 다음 틱에 도착한다. */
export function activeWires(rec: Recording, c: Circuit, t: number): number[] {
  const { fired } = rec.frame(t)
  return c.wires.flatMap((w, i) => {
    const prim = rec.map.get(w.src)?.out[w.srcPort]
    const slot = prim === undefined ? undefined : rec.slot.get(prim)
    return slot !== undefined && fired[slot] ? [i] : []
  })
}
