import { describe, expect, it, vi } from 'vitest'
import { findLevel } from '../../../levels/index.ts'
import type { Acts } from '../acts.ts'
import { curtain, storyOf } from '../stories.ts'
import { circuits, play, testScene } from '../testScene.ts'
import { HEAP, heapOf } from './pose.ts'
import { heapPath } from './shapes.ts'

// 케이스가 많은 레벨은 회로마다 수백 틱의 자세를 견준다
vi.setConfig({ testTimeout: 60_000 })

const IDS = ['4-6', '5-1', '5-2', '5-3', '5-4', '5-5']
for (const id of IDS) testScene(id)

const run = (n: number, from: number) => Array.from({ length: n }, (_, i) => from + i)
const make = (inputs: Record<string, number[]>, outputs: Record<string, number[]>, want: Record<string, number>, settle = 0, end = 180): Acts => ({
  inputs, settle, end, earliest: {}, want,
  outputs: Object.fromEntries(Object.entries(outputs).map(([k, ts]) => [k, ts.map((t) => ({ t, n: 1 }))])),
})
const pose = (id: string, acts: Acts, t: number) => storyOf(id).pose(acts, t) as Record<string, number>

describe('4-6 볼이 비었는지', () => {
  const at = (tap: number[], take: number[], taken: number[], empty: number[], want: [number, number]) => (
    make({ tap, take }, { taken, empty }, { taken: want[0], empty: want[1] }, 8, 95)
  )
  it.each([
    ['대답이 없다', at([2], [14], [], [], [1, 0]), false, 28, '달라고 손을 내밀었는데 아무 대답이 없었어요'],
    ['있는데 비었다', at([2], [14], [], [23], [1, 0]), false, 25, '볼에 씨앗이 있는데 비었다고 했어요'],
    ['없는데 뱉었다', at([], [14], [23], [], [0, 1]), false, 25, '볼이 비었는데 없는 씨앗을 뱉어 냈어요'],
    ['두 번 대답했다', at([2, 3], [14], [23, 27], [], [1, 0]), false, 29, '한 번 달라고 했는데 두 번 대답했어요'],
    ['둘 다 알렸다', at([2], [14], [23], [24], [1, 0]), false, 26, '한 번 달라고 했는데 뺐다와 비었다를 모두 알렸어요'],
    ['손이 없는데 뱉었다', at([2], [14], [10], [], [0, 0]), false, 12, '아무도 달라고 하지 않았는데 씨앗을 뱉었어요'],
    ['다음 손이 먼저 온다', at([2, 3], [14, 20], [], [], [2, 0]), false, 20, '달라고 손을 내밀었는데 아무 대답이 없었어요'],
    ['순서가 바뀌었다', at([2], [14, 31], [40], [23], [1, 1]), true, 41, '대답한 때는 어긋났지만, 뺐다와 비었다의 수는 모두 맞아요'],
    ['맞다', at([2], [14, 31], [23], [40], [1, 1]), true, 41, '씨앗이 있으면 내주고, 없으면 비었다고 알렸어요'],
  ])('%s', (_, acts, ok, tick, text) => {
    expect(storyOf('4-6').ending(acts)).toMatchObject({ ok, tick, text })
  })

  it('넣으면 볼이 부풀고, 뺐다가 오면 하나 줄고, 비었다고 해도 든 씨앗은 그대로다', () => {
    expect(pose('4-6', at([2, 3], [14], [23], [], [1, 0]), 5.5)).toMatchObject({ cheek: 2, held: 2 })
    expect(pose('4-6', at([2, 3], [14], [23], [], [1, 0]), 24.5)).toMatchObject({ cheek: 1, held: 1 })
    const lie = pose('4-6', at([2, 3], [14], [], [23], [1, 0]), 23.5)
    expect(lie).toMatchObject({ held: 2, show: 1 })
  })
})

describe('5장 접시', () => {
  const abc = (n: number) => run(n, 2)
  it.each([
    ['5-1', '빈 판', make({ a: abc(3), go: [20] }, { out: [] }, { out: 3 }), 34, '시작이 왔는데 씨앗을 볼에 문 채 내놓지 않았어요'],
    ['5-1', '하나 모자람', make({ a: abc(3), go: [20] }, { out: [30, 39] }, { out: 3 }), 53, '접시를 다 채우지 못하고 멈춰 1개가 모자라요'],
    ['5-1', '하나 넘침', make({ a: abc(3), go: [20] }, { out: [30, 39, 48, 57] }, { out: 3 }), 59, '접시가 다 찼는데 씨앗을 또 뱉었어요'],
    ['5-1', '멈추지 않음', make({ a: abc(3), go: [20] }, { out: run(150, 30) }, { out: 3 }), 69, '쏟아지는 씨앗에 햄스터가 파묻혔어요'],
    ['5-1', '시작 없음', make({ a: abc(3), go: [] }, { out: [9] }, { out: 0 }), 11, '시작이 오지 않았는데 씨앗을 뱉었어요'],
    ['5-1', '끝에서 넘침', make({ a: abc(1), go: [20] }, { out: [30, 180] }, { out: 1 }), 180, '접시가 다 찼는데 씨앗을 또 뱉었어요'],
    ['5-2', '한 배', make({ a: abc(3), go: [20] }, { out: [30, 39, 48] }, { out: 6 }), 62, '씨앗 하나에 한 쪽씩만 놓아 3쪽이 모자라요'],
    ['5-3', '한 번만', make({ a: abc(3), go: [20, 141, 262] }, { out: [30, 39, 48] }, { out: 9 }, 0, 400), 155, '두 번째 접시를 받고는 몇 개였는지 잊었어요'],
    ['5-4', '빼지 않음', make({ a: abc(3), b: [9], go: [20] }, { out: [30, 39, 48] }, { out: 2 }, 0, 260), 50, '아기 새의 몫을 빼지 않고 모두 내놓았어요'],
    ['5-5', '한 줄만', make({ a: abc(2), b: abc(3), go: [20] }, { out: [39, 48] }, { out: 6 }, 0, 600), 62, '한 줄만 채우고 멈춰 4개가 모자라요'],
  ])('%s %s', (id, _, acts, tick, text) => {
    expect(storyOf(id).ending(acts)).toMatchObject({ ok: false, tick, text })
  })

  it('참조 해답의 막이 내릴 때 접시에 놓인 수는 바라는 수와 같고 넘친 것이 없다', () => {
    for (const id of IDS) {
      const level = findLevel(id)!
      level.cases.forEach((_, i) => {
        const acts = play(level, level.reference, i)
        const finish = storyOf(id).ending(acts)
        const last = pose(id, acts, curtain(acts, finish) + 0.5)
        expect(last, `${id} ${i + 1}`).toMatchObject({ placed: acts.want[id === '4-6' ? 'taken' : 'out'], spilt: 0, worry: 0 })
      })
    }
  })

  it('꺼낸 뒤 또 꺼내면 볼에 다시 담는다', () => {
    const level = findLevel('5-3')!
    const acts = play(level, level.reference, 1)
    expect([19.5, 60.5, 140.5, 292.5].map((t) => pose('5-3', acts, t).held)).toEqual([3, 3, 3, 0])
  })

  it('새가 먹은 것과 놓은 것과 남은 것을 더하면 A 다', () => {
    const acts = make({ a: abc(3), b: [9, 10], go: [20] }, { out: [60, 70] }, { out: 1 }, 0, 260)
    const { fed0, fed1, placed, spilt, held } = pose('5-4', acts, 100.5)
    expect(fed0 + fed1 + placed + spilt + held).toBe(3)
  })

  it('하나도 내놓지 않으면 새도 굶는다', () => {
    const acts = make({ a: abc(3), b: [9], go: [20] }, { out: [] }, { out: 2 }, 0, 260)
    expect(pose('5-4', acts, 40.5)).toMatchObject({ fed0: 0, held: 3 })
  })

  it('접시가 없으면 접시가 놓였거나 기다린다고 하지 않는다', () => {
    const none = make({ a: abc(3), b: [], go: [20] }, { out: [] }, { out: 0 }, 0, 600)
    const said = run(30, 20).map((t) => storyOf('5-5').say(none, t))
    expect(said[0]).toBe('시작이 왔지만 채울 접시가 없어요')
    expect(said.filter((text) => /놓였|기다리/.test(text))).toEqual([])
    const spilt = make({ a: [], go: [20] }, { out: [30] }, { out: 0 })
    expect(storyOf('5-1').say(spilt, 31)).toBe('접시 밖에 씨앗이 떨어져 있어요')
  })

  it('접시가 여럿이면 멈춘 접시의 이야기만 한다', () => {
    const at = (out: number[]) => storyOf('5-3').ending(make({ a: abc(2), go: [20, 80] }, { out }, { out: 4 }, 0, 400)).text
    expect(at([30, 90])).toBe('첫 번째 접시를 다 채우지 못했어요')
    expect(at([90, 99])).toBe('첫 번째 접시에 아무것도 놓지 않았어요')
    expect(at([30, 39, 90])).toBe('두 번째 접시를 다 채우지 못했어요')
    expect(at([30, 39])).toBe('두 번째 접시를 받고는 몇 개였는지 잊었어요')
  })

  it('순서가 이상해도 합이 맞으면 통과이고, 문장은 숨기지 않는다', () => {
    const early = make({ a: abc(3), go: [20] }, { out: [4, 5, 6] }, { out: 3 })
    expect(storyOf('5-1').ending(early)).toMatchObject({ ok: true, text: '시작보다 먼저 나온 것이 있지만 모두 3개예요' })
    const uneven = make({ a: abc(2), go: [20, 100] }, { out: [30, 40, 50, 110] }, { out: 4 }, 0, 400)
    expect(storyOf('5-3').ending(uneven)).toMatchObject({ ok: true, text: '때는 어긋났지만 모두 4개를 놓았어요' })
  })
})

describe('씨앗 더미', () => {
  it('몇 개는 그대로 그리고, 쏟아져도 그리는 수에 끝이 있다', () => {
    expect([0, 1, 6].map(heapOf)).toEqual([0, 1, 6])
    expect(heapOf(5000)).toBe(HEAP)
    expect(heapPath(HEAP).match(/M/g)).toHaveLength(HEAP * 3)
  })

  it('600틱 동안 쏟아져도 한 프레임이 가볍다', () => {
    const level = findLevel('5-5')!
    const acts = play(level, circuits(level)['자기 고리 둘 (매 틱 2발)'], 0)
    pose('5-5', acts, 0)
    const from = performance.now()
    for (let i = 0; i < 1000; i++) pose('5-5', acts, i * 0.6)
    expect((performance.now() - from) / 1000).toBeLessThan(1)
  })
})
