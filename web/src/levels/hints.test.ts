import { describe, expect, it } from 'vitest'
import { connect, copyNodes, newBoard, pasteNodes } from '../core/circuit.ts'
import { grade } from '../core/grade.ts'
import type { Circuit, InPort, NodeKind, OutPort, Weight } from '../core/types.ts'
import { findLevel } from './index.ts'

/** 힌트의 한 구절과, 그 구절이 시키는 일. 끝점은 '이름' 또는 '이름.단자' */
type Step = [phrase: string, ...wires: [src: string, dst: string, w?: Weight][]]

interface Recipe {
  id: string
  /** 회로를 복사해 올 레벨 */
  from: string
  at: [number, number]
  /** 붙인 노드의 이름. 원래 놓은 순서다 */
  pasted: string[]
  /** 새로 놓는 노드 */
  placed: Record<string, [NodeKind, number, number, number?]>
  steps: Step[]
  /** 마지막 힌트가 만드는 법 전체를 말한다 */
  complete?: true
}

const recipes: Recipe[] = [
  {
    id: '4-4',
    from: '4-3',
    at: [2, 0],
    pasted: ['x0', 'x1', 'x2', 'x3'],
    placed: { late: ['delay', 2, 4, 2] },
    steps: [
      ['닿음에서 고리로', ['tap', 'x0']],
      ['고리에서 근육으로', ['x3', 'out']],
      ['잊기에서 길이 2 지연선을 거쳐 그 칸으로 억제선', ['forget', 'late'], ['late', 'x0', -1]],
    ],
  },
  {
    id: '4-6',
    complete: true,
    from: '4-5',
    at: [2, 0],
    pasted: ['x0', 'x1', 'x2', 'x3', 'req', 'kill', 'hold'],
    placed: { wait: ['delay', 3, 6, 7], zero: ['neuron', 6, 4], some: ['neuron', 6, 6] },
    steps: [
      ['넣기를 고리의 1번 칸에', ['tap', 'x0']],
      ['빼기를 요청과 길이 7 지연선에', ['take', 'req'], ['take', 'wait']],
      ['"비었다" 앞 뉴런에 지연선과 요청을 흥분선으로, 쉬지 않는 뉴런을 억제선으로',
        ['wait', 'zero'], ['req', 'zero'], ['hold', 'zero', -1]],
      ['"뺐다" 앞 뉴런에 지연선은 흥분선, 요청은 억제선으로', ['wait', 'some'], ['req', 'some', -1]],
      ['지연선에서 요청으로 억제선', ['wait', 'req', -1]],
      ['두 앞 뉴런을 각각 "비었다"와 "뺐다"에', ['zero', 'empty'], ['some', 'taken']],
    ],
  },
  {
    id: '5-5',
    complete: true,
    from: '5-3',
    at: [4, 1],
    pasted: ['x', 'copy'],
    placed: { y: ['memory', 2, 4] },
    steps: [
      ['수 A를 첫째의 "넣기"에', ['a', 'x.in']],
      ['수 B를 B의 "넣기"에', ['b', 'y.in']],
      ['첫째의 "뺐다"를 결과에', ['x.some', 'out']],
      ['시작을 B의 "빼기"에', ['go', 'y.take']],
      ['B의 "뺐다"를 첫째의 "빼기"에', ['y.some', 'x.take']],
      ['둘째의 "비었다"를 B의 "빼기"에', ['copy.none', 'y.take']],
    ],
  },
]

function follow({ id, from, at, pasted, placed }: Recipe, steps: Step[]): Circuit {
  const level = findLevel(id)!
  const { reference } = findLevel(from)!
  const clip = copyNodes(reference, reference.nodes.map((n) => n.id))
  expect(clip.nodes).toHaveLength(pasted.length)
  const start = pasteNodes(newBoard(level), clip, ...at, level.cols, level.rows)!
  let { circuit } = start
  const ids = new Map(circuit.nodes.filter((n) => n.locked).map((n) => [n.label, n.id]))
  pasted.forEach((name, i) => ids.set(name, start.ids[i]))
  for (const [name, [kind, gx, gy, length]] of Object.entries(placed)) {
    const one = { nodes: [{ kind, gx: 0, gy: 0, length }], wires: [] }
    const next = pasteNodes(circuit, one, gx, gy, level.cols, level.rows)!
    circuit = next.circuit
    ids.set(name, next.ids[0])
  }
  for (const [src, dst, w] of steps.flatMap(([, ...wires]) => wires)) {
    const [a, aPort = 'out'] = src.split('.')
    const [b, bPort = 'in'] = dst.split('.')
    circuit = connect(circuit, ids.get(a)!, aPort as OutPort, ids.get(b)!, bPort as InPort, w)!
  }
  return circuit
}

/** 레벨 사이의 복사는 고정 장치에 이은 선을 버린다. 힌트가 그 선을 다시 이으라고 해야 한다 */
describe.each(recipes)('$from 회로를 복사해 $id 을(를) 힌트대로 만든다', (recipe) => {
  const level = findLevel(recipe.id)!
  const text = level.hints.join(' ')

  it('힌트에 적힌 것만 해도 통과한다', () => {
    const said = recipe.steps.filter(([phrase]) => text.includes(phrase))
    expect(grade(level, follow(recipe, said)).ok).toBe(true)
  })

  it.runIf(recipe.complete)('마지막 힌트만 보고 만들어도 통과한다', () => {
    const last = level.hints.at(-1)!
    const said = recipe.steps.filter(([phrase]) => last.includes(phrase))
    expect(grade(level, follow(recipe, said)).ok).toBe(true)
  })

  it.each(recipe.steps)('빠뜨리면 통과하지 못한다: %s', (phrase) => {
    expect(grade(level, follow(recipe, recipe.steps.filter(([p]) => p !== phrase))).ok).toBe(false)
  })
})
