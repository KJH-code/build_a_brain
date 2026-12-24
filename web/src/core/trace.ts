import { Sim, slotsOf } from './sim.ts'
import type { Frame, Net, NodeMap, Trace } from './types.ts'

/** 0..end 틱을 돌리고 매 틱의 상태를 남긴다. inputs 의 이름은 input 장치의 label 이다. */
export function runTrace(net: Net, inputs: Record<string, number[]>, end: number): Trace {
  const sim = new Sim(net)
  const initial = sim.frame()
  const plan = Object.entries(inputs).map(([label, ticks]) => ({
    ids: net.neurons.filter((n) => n.kind === 'input' && n.label === label).map((n) => n.id),
    ticks: new Set(ticks),
  }))

  const frames: Frame[] = []
  for (let t = 0; t <= end; t++) {
    for (const { ids, ticks } of plan) {
      if (ticks.has(t)) ids.forEach((id) => sim.inject(id))
    }
    sim.step()
    frames.push(sim.frame())
  }
  return { frames, initial, slot: slotsOf(net) }
}

/** 기억 블록에 담긴 값 = 고리에서 발화 중인 수 + 남은 막전위. t = -1 이면 시작 상태 */
export function memoryValue(trace: Trace, map: NodeMap, t: number): number {
  const frame = t < 0 ? trace.initial : trace.frames[t]
  let value = 0
  for (const id of map.ring) {
    const i = trace.slot.get(id)
    if (i !== undefined) value += frame.pot[i] + (frame.fired[i] ? 1 : 0)
  }
  return value
}
