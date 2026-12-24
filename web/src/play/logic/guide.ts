import type { Circuit, CircuitNode } from '../../core/types.ts'
import { type Tool, isPart } from './editor.ts'

export type Cue =
  | { kind: 'cell'; gx: number; gy: number }
  | { kind: 'link'; from: number; to: number }
  | { kind: 'verify' }

export interface GuideStep {
  /** 1..4 */
  step: number
  text: string
  cue: Cue | null
}

export const GUIDE_STEPS = 4

/** 고르기 도구를 들었을 때의 안내 */
export const SELECT_HINT = '빈 곳에서 끌면 여럿을 골라요. 고른 것을 끌면 옮겨지고, 다른 것을 끌면 이어져요'

function spread(c: Circuit, from: number, way: 'on' | 'back'): Set<number> {
  const seen = new Set([from])
  for (const id of seen) {
    for (const w of c.wires) {
      if (w.w !== 1) continue
      if (way === 'on' && w.src === id) seen.add(w.dst)
      if (way === 'back' && w.dst === id) seen.add(w.src)
    }
  }
  return seen
}

/**
 * 1-1 의 첫 안내. 지금 회로만 보고 다음에 할 일을 고른다.
 * 어떤 순서로 해도, 뉴런 없이 바로 이어도 막히지 않는다.
 */
export function guideStep(c: Circuit, tool: Tool): GuideStep | null {
  const eye = c.nodes.find((n) => n.kind === 'input')
  const lid = c.nodes.find((n) => n.kind === 'output')
  if (!eye || !lid) return null
  const reached = spread(c, eye.id, 'on')
  if (reached.has(lid.id)) {
    return { step: 4, text: '길이 이어졌어요. 검증을 눌러 확인하세요', cue: { kind: 'verify' } }
  }
  if (c.wires.some((w) => w.w === -1)) {
    return { step: 3, text: '파란 선은 신호를 막아요. 선을 눌러 검은 선으로 되돌리세요', cue: null }
  }
  const neurons = c.nodes.filter((n) => n.kind === 'neuron')
  if (neurons.length === 0) {
    const text = isPart(tool) ? '빈 칸을 눌러 뉴런을 놓으세요' : '뉴런 도구를 고르고 빈 칸을 눌러 뉴런을 놓으세요'
    return { step: 1, text, cue: { kind: 'cell', gx: Math.floor((eye.gx + lid.gx) / 2), gy: eye.gy } }
  }
  if (tool === 'erase') return { step: 2, text: '뉴런 도구를 고르면 선을 이을 수 있어요', cue: null }
  const pickLast = (set: Set<number>): CircuitNode | undefined => neurons.filter((n) => set.has(n.id)).at(-1)
  const fromEye = pickLast(reached)
  if (fromEye) {
    return { step: 3, text: '뉴런을 누른 채 눈꺼풀까지 끌어 이으세요', cue: { kind: 'link', from: fromEye.id, to: lid.id } }
  }
  const next = pickLast(spread(c, lid.id, 'back')) ?? neurons[0]
  return { step: 2, text: '눈을 누른 채 뉴런까지 끌어 이으세요', cue: { kind: 'link', from: eye.id, to: next.id } }
}
