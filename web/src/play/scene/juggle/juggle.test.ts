import { describe, expect, it } from 'vitest'
import { findLevel } from '../../../levels/index.ts'
import type { Acts } from '../acts.ts'
import { curtain, storyOf } from '../stories.ts'
import { play, testScene } from '../testScene.ts'
import { BALLS, flying, planOf } from './plan.ts'

const IDS = ['4-3', '4-4', '4-5']
IDS.forEach(testScene)

/** 4-3 은 forget 없이, 4-4 는 forget 과 함께 */
function acts(tap: number, out: [number, number][], want: number, forget?: number): Acts {
  const { settle, end } = findLevel(forget === undefined ? '4-3' : '4-4')!
  return {
    inputs: { tap: Array.from({ length: tap }, (_, i) => 2 + i), ...(forget === undefined ? {} : { forget: [forget] }) },
    outputs: { out: out.map(([t, n]) => ({ t, n })) }, settle, end, earliest: {}, want: { out: want },
  }
}
/** 틱마다 1발 */
const at = (...ticks: number[]) => ticks.map((t): [number, number] => [t, 1])
/** from 부터 to 까지 4틱마다 */
const loop = (from: number, to: number, n = 1): [number, number][] => (
  Array.from({ length: Math.floor((to - from) / 4) + 1 }, (_, i) => [from + 4 * i, n])
)
const merge = (...rows: [number, number][][]) => rows.flat().toSorted((a, b) => a[0] - b[0])
const finish = (a: Acts) => planOf(a).finish

describe('공의 수', () => {
  it.each(IDS)('%s: 해답이면 세는 동안 도는 공이 바라는 수와 같다', (id) => {
    const level = findLevel(id)!
    level.cases.forEach((_, i) => {
      const a = play(level, level.reference, i)
      const plan = planOf(a)
      for (let t = a.settle + 3; t <= a.end; t++) expect(flying(plan, t)).toBe(a.want.out / 3)
      // 던져 준 공만 돈다. 갈매기 말고는 아무도 공을 가져가지 않는다
      expect(plan.balls).toHaveLength(a.inputs.tap.length)
      expect(plan.balls.filter((b) => b.fate).map((b) => b.fate!.kind)).toEqual(a.inputs.forget?.length ? ['gull'] : [])
      // 채 가는 모습이 막이 내리기 전에 보인다
      if (plan.gull) expect(plan.gull.snatch).toBeLessThanOrEqual(curtain(a, plan.finish))
    })
  })

  it('해답마다 위상이 달라도 같은 이야기다', () => {
    for (let first = 3; first <= 9; first++) {
      expect(finish(acts(1, loop(first, 27), 3)).text).toBe('공 1개를 쉬지 않고 세 바퀴 돌렸어요')
    }
  })

  it('한꺼번에 아무리 많이 던져도 그리는 공은 정해진 수를 넘지 않는다', () => {
    const a = acts(4, Array.from({ length: 28 }, (_, t) => [t, 9]), 12)
    expect(Math.max(...planOf(a).balls.map((b) => b.slot))).toBeLessThan(BALLS)
    expect(finish(a).ok).toBe(false)
  })
})

describe('결말', () => {
  it.each([
    ['빈 판', acts(2, [], 6), false, 19, '공을 들고만 있다가 크림 파이를 맞았어요'],
    ['한 번만 던졌다', acts(1, at(4), 3), false, 19, '공을 떨어뜨려서 크림 파이를 맞았어요'],
    ['하나만 돈다', acts(2, loop(7, 27), 6), false, 19, '손에 남은 공을 던지지 않아 크림 파이를 맞았어요'],
    ['마지막 바퀴에 모자라다', acts(1, loop(7, 23), 3), false, 27, '공을 떨어뜨려서 크림 파이를 맞았어요'],
    ['매 틱 던진다', acts(1, at(...Array.from({ length: 24 }, (_, i) => 4 + i)), 3), false, 17, '던진 공이 너무 많아 하나가 머리에 떨어졌어요'],
    ['마지막 틱에 하나 많다', acts(1, merge(loop(7, 27), at(26)), 3), false, 27, '던진 공이 너무 많아 하나가 머리에 떨어졌어요'],
    ['오지 않은 공을 던진다', acts(0, at(20), 0), false, 20, '없어야 할 공을 던져서 머리에 맞았어요'],
    ['오지 않으면 가만히 있는다', acts(0, [], 0), true, 3, '공이 오지 않아 손도 가만히 있었어요'],
    ['세기 전에만 던졌다', acts(0, at(4), 0), true, 27, '세는 동안에는 공을 한 번도 던지지 않았어요'],
    ['합만 맞다', acts(1, at(16, 17, 18), 3), true, 27, '박자는 흐트러졌지만 세 바퀴 동안 모두 3번 던졌어요'],
    ['한 틱에 몰아 던졌다', acts(1, [[20, 3]], 3), true, 27, '박자는 흐트러졌지만 세 바퀴 동안 모두 3번 던졌어요'],
    ['잊지 않았다', acts(1, loop(7, 43), 0, 16), false, 35, '공을 채 가지 못한 갈매기가 모자를 쪼았어요'],
    ['둘 다 잊었다', acts(2, [...loop(7, 19), ...loop(8, 20)].toSorted((a, b) => a[0] - b[0]), 3, 16), false, 35, '공을 떨어뜨려서 크림 파이를 맞았어요'],
    ['하나를 잊었다', acts(1, loop(7, 19), 0, 16), true, 21, '갈매기가 공을 채 가서 두 손이 비었어요'],
    ['들고만 있던 공을 내줬다', acts(1, [], 0, 16), true, 17, '갈매기가 공을 채 가서 두 손이 비었어요'],
  ] as [string, Acts, boolean, number, string][])('%s', (_, a, ok, fall, text) => {
    const end = finish(a)
    expect(end).toMatchObject({ ok, text })
    expect(end.fall ?? end.tick).toBe(fall)
  })

  it('나쁜 결말은 놀라는 모습이 보이도록 두 틱 더 간다', () => {
    const { fall, tick } = finish(acts(2, [], 6))
    expect(tick - fall!).toBe(2)
  })
})

describe('자세', () => {
  it('보이는 공은 튀지 않고 이어서 움직인다', () => {
    for (const id of IDS) {
      const level = findLevel(id)!
      const story = storyOf(id)!
      for (const circuit of [level.reference, { ...level.reference, wires: level.reference.wires.slice(1) }]) {
        level.cases.forEach((_, i) => {
          const a = play(level, circuit, i)
          let last = story.pose(a, -1) as Record<string, number>
          for (let t = -0.98; t <= level.end + 0.5; t += 0.02) {
            const p = story.pose(a, t) as Record<string, number>
            for (let k = 0; k < BALLS; k++) {
              if (!(p[`show${k}`] > 0) || !(last[`show${k}`] > 0)) continue
              const jump = Math.hypot(p[`x${k}`] - last[`x${k}`], p[`y${k}`] - last[`y${k}`])
              expect(jump, `${id} 케이스 ${i + 1} ${t.toFixed(2)}`).toBeLessThan(9)
            }
            last = p
          }
        })
      }
    }
  })
})
