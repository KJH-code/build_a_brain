import { describe, expect, it } from 'vitest'
import { findLevel } from '../../levels/index.ts'
import type { Acts } from './acts.ts'
import * as eye from './eye.ts'
import { type Beat, swing } from './motion.ts'
import { bowOf, curtain, storyOf } from './stories.ts'
import { play, testScene } from './testScene.ts'

const IDS = ['1-1', '1-2', '1-3']
IDS.forEach(testScene)

const SCENES = IDS.map((id) => ({ id, level: findLevel(id)!, story: storyOf(id) }))

describe('몸의 움직임', () => {
  const MOVE = { wind: 0.2, reach: 0.3, hold: 0.8, back: 1.2, snap: 2 }
  const at = (beats: Beat[], time: number) => swing(beats, time, MOVE)

  it('받은 틱에 세우면 가장 강한 자세다. 바로 다음 틱에 또 와도 같다', () => {
    expect(at([{ t: 4 }], 4.5)).toBe(1)
    const row = [{ t: 4 }, { t: 5 }, { t: 6 }]
    for (const t of [4.5, 5.5, 6.5]) expect(at(row, t)).toBeCloseTo(1)
    // 사이에는 돌아온다
    expect(at(row, 4.95)).toBeLessThan(0.1)
  })

  it('튀지 않고 이어진다', () => {
    const beats = [{ t: 1 }, { t: 2 }, { t: 5 }]
    for (let t = -1; t < 9; t += 0.01) expect(Math.abs(at(beats, t + 0.01) - at(beats, t))).toBeLessThan(0.12)
  })

  it('신호가 없으면 가만히 있다', () => {
    for (const t of [-1, 0, 7.3]) expect(at([], t)).toBe(0)
  })
})

describe('먼지가 눈에 붙는 결말', () => {
  it('끝보다 두 틱 넘게 앞에서 벌어져, 아파하는 모습이 보인다', () => {
    const { level } = SCENES[0]
    const acts: Acts = { inputs: { eye: [2] }, outputs: { lid: [] }, settle: level.settle, end: level.end, earliest: level.earliest, want: { lid: 1 } }
    const { fall, tick } = eye.ending(acts)
    expect(tick - fall!).toBeGreaterThan(2)
    expect(eye.pose(acts, fall!).tear).toBe(0)
    expect(eye.pose(acts, fall! + 0.5).squeeze).toBe(1)
    expect(eye.pose(acts, tick).tear).toBe(1)
  })

  it('언제 감든 통과하는 회로면 먼지가 눈동자에 닿지 않는다', () => {
    const { level } = SCENES[0]
    for (let hit = 3; hit <= level.end; hit++) {
      const acts: Acts = { inputs: { eye: [2] }, outputs: { lid: [{ t: hit, n: 1 }] }, settle: level.settle, end: level.end, earliest: level.earliest, want: { lid: 1 } }
      expect(eye.ending(acts).ok).toBe(true)
      for (let t = -1; t <= level.end + 0.5; t += 0.05) {
        const { dust, dustX, dustY, lookX, lookY } = eye.pose(acts, t)
        const gap = Math.hypot(dustX - eye.GAZE[0] - lookX, dustY - eye.GAZE[1] - lookY)
        // 홍채의 반지름 34 와 큰 티끌의 반지름 7
        if (dust > 0) expect(gap, `${hit}틱에 감을 때 ${t.toFixed(2)}`).toBeGreaterThan(41)
      }
    }
  })
})

describe('결말의 문장과 틱', () => {
  const acts = (id: string, marks: [number, number][], dust = true): Acts => {
    const { level } = SCENES.find((x) => x.id === id)!
    return {
      inputs: id === '1-1' ? { eye: dust ? [2] : [] } : id === '1-2' ? { skin: [2] } : {},
      outputs: { [level.outputs[0].name]: marks.map(([t, n]) => ({ t, n })) },
      settle: level.settle, end: level.end, earliest: level.earliest, want: {},
    }
  }
  const finish = (id: string, marks: [number, number][], dust = true) => storyOf(id).ending(acts(id, marks, dust))
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i): [number, number] => [from + i, 1])

  it.each([
    ['1-1', [], 16, false], ['1-1', [[3, 1]], 3, true], ['1-1', [[0, 1]], 2, true], ['1-1', [[16, 1]], 16, true],
    ['1-1', [[3, 1], [7, 1]], 7, false], ['1-1', [[4, 2]], 4, false],
    ['1-2', [], 16, false], ['1-2', [[7, 1]], 7, false], ['1-2', [[8, 1]], 8, true], ['1-2', [[16, 1]], 16, true],
    ['1-2', [[8, 1], [11, 1]], 11, false], ['1-2', [[9, 2]], 9, false], ['1-2', [[1, 1], [9, 1]], 1, false],
    ['1-3', [], 8, false], ['1-3', [[0, 1]], 8, false], ['1-3', range(0, 24), 24, true], ['1-3', range(8, 23), 24, false],
    ['1-3', [...range(8, 11), ...range(13, 24)], 12, false], ['1-3', [...range(8, 23), [24, 2]], 24, false],
  ] as [string, [number, number][], number, boolean][])('%s %j', (id, marks, tick, ok) => {
    expect(finish(id, marks)).toMatchObject({ tick, ok })
  })

  it('먼지가 없는데 감으면 그 틱이 결말이다', () => {
    expect(finish('1-1', [[5, 1]], false)).toMatchObject({ ok: false, tick: 5 })
    expect(finish('1-1', [], false).ok).toBe(true)
  })

  it('심장이 거른 틱이 있어도 합이 맞으면 통과이고, 문장은 거른 것을 숨기지 않는다', () => {
    const marks: [number, number][] = [...range(8, 9).map(([t]): [number, number] => [t, 2]), ...range(12, 24)]
    expect(finish('1-3', marks)).toMatchObject({ ok: true, text: '거른 틱이 있지만 모두 17번 뛰었어요' })
  })

  it('아무 일도 없는 케이스는 1초쯤만 보여주고, 심장은 끝까지 보여준다', () => {
    const shown = (id: string, marks: [number, number][], dust = true) => {
      const a = acts(id, marks, dust)
      return curtain(a, storyOf(id).ending(a))
    }
    expect(shown('1-1', [], false)).toBe(5)
    expect(shown('1-1', [[3, 1]])).toBe(5)
    expect(shown('1-2', [[16, 1]])).toBe(16)
    expect(shown('1-3', range(0, 24))).toBe(24)
  })
})

it('모두 통과하면 몸이 가장 많이 움직인 케이스를 남긴다', () => {
  const bow = (id: string) => {
    const level = findLevel(id)!
    return bowOf(level.cases.map((_, i) => play(level, level.reference, i)))
  }
  // 눈을 감은 케이스, 네 개를 돌린 케이스, 4 x 3 = 12
  expect([bow('1-1'), bow('4-3'), bow('5-5')]).toEqual([0, 4, 3])
})
