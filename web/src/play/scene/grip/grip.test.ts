import { describe, expect, it } from 'vitest'
import { findLevel } from '../../../levels/index.ts'
import { type Acts, counted, total } from '../acts.ts'
import { curtain } from '../stories.ts'
import { testScene } from '../testScene.ts'
import * as balloon from './balloon.ts'
import * as finger from './finger.ts'

testScene('4-1')
testScene('4-2')

type Hits = [t: number, n: number][]
const run = (from: number, to: number, n = 1): Hits => Array.from({ length: to - from + 1 }, (_, i) => [from + i, n])
const acts = (id: string, inputs: Acts['inputs'], hits: Hits, want: number): Acts => {
  const { settle, end, earliest } = findLevel(id)!
  return { inputs, outputs: { out: hits.map(([t, n]) => ({ t, n })) }, settle, end, earliest, want: { out: want } }
}

describe('손가락을 쥔 아기 손', () => {
  const at = (tap: number[], hits: Hits) => acts('4-1', { tap }, hits, tap.length > 0 ? 13 : 0)

  it.each([
    [[3], run(5, 28), true, 28, '아기가 손가락을 꼭 쥐고 놓지 않았어요'],
    [[3], [...run(16, 16, 2), ...run(18, 28)], true, 28, '느슨해진 때가 있지만 모두 13번 쥐어 손가락을 붙잡았어요'],
    [[3], [], false, 18, '손을 쥐지 않아 손가락이 그냥 빠져나갔어요'],
    [[3], run(4, 4), false, 18, '쥐었던 손이 풀려 손가락이 빠져나갔어요'],
    [[3], run(5, 27), false, 28, '쥐었던 손이 풀려 손가락이 빠져나갔어요'],
    [[3], run(5, 28, 2), false, 17, '신호가 겹쳐 손가락이 아플 만큼 세게 쥐었어요'],
    [[], [], true, 28, '닿은 것이 없어 손을 편하게 펴고 있었어요'],
    [[], run(1, 15), true, 28, '손을 잠깐 쥐었다가 다시 펴고 있었어요'],
    [[], run(28, 28), false, 28, '닿은 것이 없는데 빈 주먹을 쥐었어요'],
  ] as [number[], Hits, boolean, number, string][])('%j %j', (tap, hits, ok, tick, text) => {
    expect(finger.ending(at(tap, hits))).toMatchObject({ ok, tick, text })
  })

  it('세기 전에는 놓쳐도 손가락이 남아 있다가, 세기 시작하면 빠져나간다', () => {
    const lost = at([3], run(5, 8))
    expect(finger.pose(lost, 15.9)).toMatchObject({ slip: 0, tug: 0 })
    expect(finger.pose(lost, 18.5).slip).toBe(1)
    // 붙잡은 손은 당겨도 놓지 않는다
    const held = at([3], run(5, 28))
    expect(finger.pose(held, 17.5).tug).toBeGreaterThan(0.5)
    expect(finger.pose(held, 28.5)).toMatchObject({ slip: 0, grip: 1 })
  })
})

describe('풍선 줄을 쥔 아기', () => {
  const at = (on: number[], off: number[], hits: Hits) => (
    acts('4-2', { on, off }, hits, Math.max(-1, ...on) > Math.max(-1, ...off) ? 13 : 0)
  )

  it.each([
    [[3], [], run(5, 34), true, 34, '줄을 꼭 쥐어 풍선이 날아가지 않았어요'],
    [[3], [12], run(5, 13), true, 34, '손을 놓아 풍선이 떠올랐어요'],
    [[12], [3], run(14, 34), true, 34, '줄을 꼭 쥐어 풍선이 날아가지 않았어요'],
    [[], [5], [], true, 34, '쥔 것이 없어 손을 펴고 있었어요'],
    [[3, 15], [9], [...run(5, 10), ...run(17, 34)], true, 34, '다시 쥔 풍선을 놓치지 않았어요'],
    [[3], [12], [], true, 34, '줄을 쥐지 않아 풍선이 그대로 떠올랐어요'],
    [[3], [], [...run(22, 22, 2), ...run(24, 34)], true, 34, '느슨해진 때가 있지만 모두 13번 쥐어 풍선을 붙잡았어요'],
    [[3], [12], run(5, 34), false, 24, '줄을 놓지 않아 풍선에 끌려 올라갔어요'],
    [[3], [], [], false, 24, '줄이 손에 닿았는데 쥐지 않아 풍선이 날아갔어요'],
    [[3], [], run(4, 4), false, 24, '계속 쥐지 못해 풍선이 날아갔어요'],
    [[3], [], run(5, 34, 2), false, 23, '신호가 겹쳐 줄을 너무 세게 당겨 풍선이 터졌어요'],
    [[], [5], run(1, 34), false, 23, '손에 줄이 없는데 빈 주먹을 쥐었어요'],
    [[], [5], run(34, 34), false, 34, '손에 줄이 없는데 빈 주먹을 쥐었어요'],
  ] as [number[], number[], Hits, boolean, number, string][])('%j %j %j', (on, off, hits, ok, tick, text) => {
    expect(balloon.ending(at(on, off, hits))).toMatchObject({ ok, tick, text })
  })

  it('쥔 채면 줄이 손에 있고, 놓으면 막이 내리기 전에 떠오른다', () => {
    const kept = at([3], [], run(5, 34))
    for (const t of [3, 5.5, 22.5, 34.5]) expect(balloon.pose(kept, t).away).toBe(0)
    const freed = at([3], [12], run(5, 13))
    expect(balloon.pose(freed, 13.9).away).toBe(0)
    expect(balloon.pose(freed, curtain(freed, balloon.ending(freed)) + 0.5).away).toBeGreaterThan(1)
    // 떠났던 줄이 다시 손에 온다
    const again = at([3, 15], [9], [...run(5, 10), ...run(17, 34)])
    expect(balloon.pose(again, 12.4).away).toBeGreaterThan(0.9)
    for (const t of [15, 34.5]) expect(balloon.pose(again, t).away).toBe(0)
  })

  it('끌려 올라가는 것은 놓아야 할 줄을 쥐고 있을 때뿐이다', () => {
    const lifted = at([3], [12], run(5, 34))
    expect(total(counted(lifted, 'out'))).toBe(13)
    expect(balloon.pose(lifted, 21.9).lift).toBeCloseTo(0)
    expect(balloon.pose(lifted, 24.5).lift).toBeGreaterThan(0.9)
    expect(balloon.pose(at([], [5], run(1, 34)), 24.5).lift).toBeCloseTo(0)
  })
})
