import type {
  Circuit, CircuitNode, Expanded, InPort, NetNeuron, NodeMap, OutPort, PrimKind, Synapse, Weight,
} from './types.ts'

export const DELAY_MIN = 2
export const DELAY_MAX = 16

/** 기억 블록의 고리 길이. parts.py mk_loop 의 L */
const RING = 4
/** 기억 블록이 답을 내기까지 기다리는 틱. parts.py mk_decjz 의 wait = L + 3 */
const WAIT = RING + 3

/** 정수로 만들고 lo..hi 로 자른다. 숫자가 아니면 lo */
export function clampInt(n: number, lo: number, hi: number): number {
  return Number.isNaN(n) ? lo : Math.min(hi, Math.max(lo, Math.trunc(n)))
}

export function delayLength(node: Pick<CircuitNode, 'length'>): number {
  return clampInt(node.length ?? DELAY_MIN, DELAY_MIN, DELAY_MAX)
}

export function inPorts(kind: CircuitNode['kind']): InPort[] {
  if (kind === 'input') return []
  return kind === 'memory' ? ['in', 'take'] : ['in']
}

export function outPorts(kind: CircuitNode['kind']): OutPort[] {
  if (kind === 'output') return []
  return kind === 'memory' ? ['some', 'none'] : ['out']
}

/** 편집 회로를 원시 회로로 펼친다. 뉴런 순서는 nodes 순서를 따른다. */
export function expand(c: Circuit): Expanded {
  const neurons: NetNeuron[] = []
  const synapses: Synapse[] = []
  const map = new Map<number, NodeMap>()

  const add = (kind: PrimKind = 'neuron', seed = 0, label = ''): number => {
    const id = neurons.length + 1
    neurons.push({ id, kind, seed, label })
    return id
  }
  const link = (src: number, dst: number, w: Weight = 1) => {
    synapses.push({ src, dst, w })
  }
  const chain = (length: number, label = ''): number[] => {
    const ids = Array.from({ length }, (_, i) => add('neuron', 0, i === 0 ? label : ''))
    for (let i = 1; i < length; i++) link(ids[i - 1], ids[i])
    return ids
  }

  /** parts.py 의 mk_loop + mk_tonic + mk_decjz */
  const memory = (label: string): NodeMap => {
    const ring = chain(RING, label)
    link(ring[RING - 1], ring[0])

    const bias = add('neuron', 1)
    link(bias, bias)

    const go = add()
    const req = add()
    const kill = add()
    const zero = add()
    const nz = add()
    link(req, req)
    link(go, req)

    // 요청이 있고 감소 지점의 2칸 앞에 스파이크가 있을 때만 kill 이 발화한다
    link(req, kill)
    link(ring[RING - 2], kill)
    link(bias, kill, -1)
    link(kill, kill, -1)
    link(kill, ring[0], -1)
    link(kill, req, -1)

    // 기다린 뒤에도 요청이 살아 있으면 비어 있던 것이다
    const wait = chain(WAIT)
    const end = wait[WAIT - 1]
    link(go, wait[0])
    link(end, zero)
    link(req, zero)
    link(bias, zero, -1)
    link(end, nz)
    link(req, nz, -1)
    link(end, req, -1)

    return {
      in: { in: ring[0], take: go },
      out: { some: nz, none: zero },
      all: [...ring, bias, go, req, kill, zero, nz, ...wait],
      ring,
    }
  }

  for (const node of c.nodes) {
    if (node.kind === 'memory') {
      map.set(node.id, memory(node.label))
    } else if (node.kind === 'delay') {
      const all = chain(delayLength(node), node.label)
      map.set(node.id, { in: { in: all[0] }, out: { out: all[all.length - 1] }, all, ring: [] })
    } else {
      const id = add(node.kind, node.kind === 'neuron' ? node.seed : 0, node.label)
      map.set(node.id, {
        in: node.kind === 'input' ? {} : { in: id },
        out: node.kind === 'output' ? {} : { out: id },
        all: [id],
        ring: [],
      })
    }
  }

  for (const wire of c.wires) {
    const src = map.get(wire.src)?.out[wire.srcPort]
    const dst = map.get(wire.dst)?.in[wire.dstPort]
    if (src !== undefined && dst !== undefined) link(src, dst, wire.w)
  }
  return { net: { neurons, synapses }, map }
}
