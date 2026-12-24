import { addNode, connect, newBoard, type NodeSpec } from '../core/circuit.ts'
import type { Circuit, InPort, LevelDef, OutPort, Weight } from '../core/types.ts'

/**
 * 이름으로 노드를 놓고 이어 참조 해답을 조립한다.
 * 레벨의 고정 장치는 처음부터 그 이름으로 놓여 있다.
 * 끝점은 '이름' 또는 '이름.단자' 로 쓴다. 단자를 빼면 나갈 때 out, 들어올 때 in 이다.
 *   b.excite('m.some', 'm.take')
 * 놓을 수 없거나 이을 수 없으면 바로 예외를 던진다.
 */
export class Build {
  circuit: Circuit
  private readonly level: Omit<LevelDef, 'reference'>
  private readonly ids = new Map<string, number>()

  constructor(level: Omit<LevelDef, 'reference'>) {
    this.level = level
    this.circuit = newBoard(level)
    for (const node of this.circuit.nodes) this.ids.set(node.label, node.id)
  }

  neuron(name: string, gx: number, gy: number, seed = 0): string {
    return this.place(name, { kind: 'neuron', gx, gy, seed })
  }

  delay(name: string, gx: number, gy: number, length: number): string {
    return this.place(name, { kind: 'delay', gx, gy, length })
  }

  /** (gx, gy) 부터 2x2 칸을 차지한다 */
  memory(name: string, gx: number, gy: number): string {
    return this.place(name, { kind: 'memory', gx, gy })
  }

  /** 매 틱 발화하는 뉴런: 씨앗 1 + 자기 자신으로 돌아오는 선 */
  bias(name: string, gx: number, gy: number): string {
    this.neuron(name, gx, gy, 1)
    this.excite(name, name)
    return name
  }

  excite(src: string, dst: string): void {
    this.link(src, dst, 1)
  }

  inhibit(src: string, dst: string): void {
    this.link(src, dst, -1)
  }

  /** src 에서 dst 까지, (gx, gy) 부터 오른쪽으로 놓은 뉴런 count 개를 거쳐 잇는다 */
  chain(src: string, dst: string, count: number, gx: number, gy: number): void {
    let prev = src
    for (let i = 0; i < count; i++) {
      const next = this.neuron(`(${gx + i},${gy})`, gx + i, gy)
      this.excite(prev, next)
      prev = next
    }
    this.excite(prev, dst)
  }

  private place(name: string, spec: NodeSpec): string {
    if (this.ids.has(name) || name.includes('.')) throw new Error(`쓸 수 없는 이름: ${name}`)
    const added = addNode(this.circuit, spec, this.level.cols, this.level.rows)
    if (!added) throw new Error(`놓을 수 없다: ${name} (${spec.gx}, ${spec.gy})`)
    this.circuit = added.circuit
    this.ids.set(name, added.id)
    return name
  }

  private link(src: string, dst: string, w: Weight): void {
    const [srcName, srcPort = 'out'] = src.split('.')
    const [dstName, dstPort = 'in'] = dst.split('.')
    const from = this.ids.get(srcName)
    const to = this.ids.get(dstName)
    const next = from !== undefined && to !== undefined
      && connect(this.circuit, from, srcPort as OutPort, to, dstPort as InPort, w)
    if (!next) throw new Error(`이을 수 없다: ${src} -> ${dst}`)
    this.circuit = next
  }
}

/** from 틱부터 연속 n틱. 값 n 을 입력하는 방법이다 */
export function pulses(from: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => from + i)
}

/** 레벨 정의에 참조 해답을 붙인다. */
export function defineLevel(
  level: Omit<LevelDef, 'reference'>, solve: (b: Build) => void,
): LevelDef {
  const b = new Build(level)
  solve(b)
  return { ...level, reference: b.circuit }
}
