import { describe, expect, it, test } from 'vitest'
import { LEVELS } from '../levels/index.ts'
import { groupChapters } from './chapters.ts'
import { drawCord, drawNerve, placePlate, type Mode } from './plate.ts'

const MODES: Mode[] = ['wide', 'medium', 'narrow']

describe.each(MODES)('도판 %s', (mode) => {
  const plate = placePlate(mode, [3, 3, 2, 6, 5])

  it('같은 쪽의 레벨이 서로 겹치지 않는다', () => {
    for (const side of [1, -1]) {
      const ys = plate.segments.flatMap((s) => s.levels.filter((lv) => lv.side === side).map((lv) => lv.y))
      for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(70)
    }
  })

  it.each([[[3, 3, 2, 6, 5]], [[3, 3, 2]], [[1]], [[]]])('모든 좌표가 유한하다: %j', (counts) => {
    const p = placePlate(mode, counts)
    const art = JSON.stringify([drawCord(mode, p), p.segments.map((s) => s.levels.map((lv) => drawNerve(mode, p, lv)))])
    expect(art).not.toMatch(/NaN|Infinity|null/)
  })
})

test('장으로 묶어도 순서와 수가 그대로다', () => {
  expect(groupChapters(LEVELS).flatMap((c) => c.levels)).toEqual(LEVELS)
})
