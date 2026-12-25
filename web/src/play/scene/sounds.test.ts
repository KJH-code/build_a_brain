import { expect, it } from 'vitest'
import { findLevel } from '../../levels/index.ts'
import type { Acts } from './acts.ts'
import { heldAs } from './sounds.ts'
import { STORIES, storyOf } from './stories.ts'
import { play } from './testScene.ts'

const held = (ticks: number[]) => heldAs('out', 'grip', 'release')(
  { outputs: { out: ticks.map((t) => ({ t, n: 1 })) }, end: 10 } as unknown as Acts,
)

it('이어지는 신호는 쥘 때와 놓을 때만 소리가 난다', () => {
  expect(held([])).toEqual([])
  expect(held([3, 4, 5, 8])).toEqual([
    { t: 3, name: 'grip' }, { t: 6, name: 'release' }, { t: 8, name: 'grip' }, { t: 9, name: 'release' },
  ])
  // 끝까지 쥐고 있으면 놓는 소리가 없다
  expect(held([9, 10])).toEqual([{ t: 9, name: 'grip' }])
})

it('저글링은 던질 때와 놓친 공이 떨어질 때 소리가 난다', () => {
  const level = findLevel('4-3')!
  const circuit = level.reference
  const [tap] = circuit.nodes.filter((n) => n.kind === 'input')
  const [out] = circuit.nodes.filter((n) => n.kind === 'output')
  const names = (acts: Acts) => new Set(storyOf('4-3').sounds(acts).map(({ name }) => name))
  expect(names(play(level, circuit, 3))).toEqual(new Set(['throw']))
  const once = { ...circuit, wires: [{ ...circuit.wires[0], src: tap.id, dst: out.id }] }
  expect(names(play(level, once, 3))).toEqual(new Set(['throw', 'drop']))
})

it('소리는 모두 필름 안의 정수 틱에 난다', () => {
  for (const [id, story] of Object.entries(STORIES)) {
    const level = findLevel(id)!
    level.cases.forEach((_, i) => {
      for (const { t } of story.sounds(play(level, level.reference, i))) {
        expect(Number.isInteger(t) && t >= 0 && t <= level.end, `${id}: ${t}`).toBe(true)
      }
    })
  }
})

it('팔을 계속 펴고 있어도 힘주는 소리는 매 틱 나지 않는다', () => {
  const level = findLevel('2-2')!
  level.cases.forEach((_, i) => {
    expect(storyOf('2-2').sounds(play(level, level.reference, i)).length).toBeLessThanOrEqual(6)
  })
})
