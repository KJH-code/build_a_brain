import { describe, expect, it, test } from 'vitest'
import { betterScore, nextLevel, openLevels } from './progress.ts'

const levels = ['1', '2', '3', '4'].map((id) => ({ id }))
const clearedOf = (...ids: string[]) => (id: string) => ids.includes(id)

describe('잠금', () => {
  test.each([
    [[], ['1', '2']],
    [['1'], ['1', '2', '3']],
    [['2'], ['1', '2', '3']],
    [['1', '3'], ['1', '2', '3', '4']],
    [['4'], ['1', '2', '4']],
    [['1', '2', '3', '4'], ['1', '2', '3', '4']],
  ])('깬 레벨 %j 이면 %j 이 열린다', (cleared, open) => {
    expect([...openLevels(levels, clearedOf(...cleared))]).toEqual(open)
  })

  it('레벨이 없어도 된다', () => {
    expect(openLevels([], clearedOf()).size).toBe(0)
    expect(nextLevel([], clearedOf())).toBeNull()
  })
})

test('다음 레벨은 못 깬 첫 레벨이다', () => {
  expect(nextLevel(levels, clearedOf('1', '3'))?.id).toBe('2')
  expect(nextLevel(levels, clearedOf('1', '2', '3', '4'))).toBeNull()
})

test('뉴런이 적은 쪽, 같으면 시냅스가 적은 쪽이 낫다', () => {
  const s = (neurons: number, synapses: number) => ({ neurons, synapses })
  expect(betterScore(s(3, 9), s(4, 1))).toEqual(s(3, 9))
  expect(betterScore(s(3, 9), s(3, 8))).toEqual(s(3, 8))
  expect(betterScore(s(0, 2), null)).toEqual(s(0, 2))
  expect(betterScore(null, s(0, 2))).toEqual(s(0, 2))
  expect(betterScore(null, null)).toBeNull()
})
