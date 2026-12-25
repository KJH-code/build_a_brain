import { describe, expect, it } from 'vitest'
import { findLevel } from '../../../levels/index.ts'
import type { Acts } from '../acts.ts'
import { curtain, storyOf } from '../stories.ts'
import { play, testScene } from '../testScene.ts'
import * as cat from './cat.ts'
import * as dog from './dog.ts'
import * as frog from './frog.ts'

const IDS = ['2-1', '2-2', '2-3']
IDS.forEach(testScene)

type Marks = [number, number][]
const range = (from: number, to: number, without: number[] = [], n = 1): Marks => (
  Array.from({ length: to - from + 1 }, (_, i): [number, number] => [from + i, n]).filter(([t]) => !without.includes(t))
)

function actsOf(id: string, inputs: Record<string, number[]>, marks: Marks, want: number): Acts {
  const level = findLevel(id)!
  const name = level.outputs[0].name
  return {
    inputs: { ...Object.fromEntries(level.inputs.map((d) => [d.name, []])), ...inputs },
    outputs: { [name]: marks.map(([t, n]) => ({ t, n })) },
    settle: level.settle, end: level.end, earliest: level.earliest, want: { [name]: want },
  }
}

const look = (eye: boolean, ear: boolean, marks: Marks) => (
  actsOf('2-1', { eye: eye ? [2] : [], ear: ear ? [2] : [] }, marks, eye || ear ? 1 : 0)
)
const hold = (flex: boolean, marks: Marks) => actsOf('2-2', { flex: flex ? [14] : [] }, marks, flex ? 22 : 23)
const hunt = (eye: number[], ear: number[], marks: Marks) => (
  actsOf('2-3', { eye, ear }, marks, eye.length > 0 && eye[0] === ear[0] ? 1 : 0)
)

describe('결말의 문장과 틱', () => {
  it.each([
    [look(true, false, [[3, 1]]), true, 3, /나비 쪽으로/],
    [look(false, true, [[4, 1]]), true, 4, /방울 쪽으로/],
    [look(true, false, [[1, 1]]), true, 2, /나비가 오기 전부터/],
    [look(false, false, []), true, 16, /졸았어요/],
    [look(true, false, []), false, 16, /나비가 코에/],
    [look(false, true, []), false, 16, /방울이 굴러가/],
    [look(false, false, [[3, 1]]), false, 5, /머쓱/],
    [look(true, false, [[3, 1], [5, 1]]), false, 7, /또 돌려/],
    [look(true, false, [[3, 2]]), false, 5, /한꺼번에/],
    [look(true, false, [[15, 1], [16, 1]]), false, 16, /또 돌려/],
  ] as [Acts, boolean, number, RegExp][])('2-1 %#', (acts, ok, tick, text) => {
    expect(cat.ending(acts)).toMatchObject({ ok, tick, text: expect.stringMatching(text) })
  })

  it.each([
    [hold(false, range(0, 30)), true, 30, /끝까지 막아/],
    [hold(true, range(0, 30, [15])), true, 30, /한 번 내주고/],
    [hold(true, range(0, 30, [10])), true, 30, /먼저 한 틱을 쉬고/],
    [hold(true, [...range(8, 28, [15]), [29, 2]]), true, 30, /고르지는 않았지만/],
    [hold(false, []), false, 11, /받지 못해/],
    [hold(true, range(0, 30)), false, 18, /두 근육이 맞서/],
    [hold(false, range(0, 30, [20])), false, 22, /20틱에 신호를 걸러/],
    [hold(false, range(0, 12)), false, 15, /12틱 뒤로 신호가 끊겨/],
    [hold(true, range(0, 30, [15, 20])), false, 22, /더 쉬어/],
    [hold(true, range(0, 30, [10, 15])), false, 12, /10틱에 신호를 걸러/],
    [hold(false, range(0, 30, [], 2)), false, 10, /겹쳐/],
    [hold(false, range(0, 29)), false, 30, /29틱 뒤로/],
  ] as [Acts, boolean, number, RegExp][])('2-2 %#', (acts, ok, tick, text) => {
    expect(dog.ending(acts)).toMatchObject({ ok, tick, text: expect.stringMatching(text) })
  })

  it.each([
    [hunt([3], [3], [[5, 1]]), true, 5, /한 번에 잡았어요/],
    [hunt([3], [3], [[1, 1]]), true, 3, /미리 혀를/],
    [hunt([3], [], []), true, 21, /나뭇잎이라/],
    [hunt([], [3], []), true, 21, /보이지 않는 소리/],
    [hunt([3], [7], []), true, 21, /따로 온/],
    [hunt([3], [3], []), false, 21, /콧등에/],
    [hunt([3], [], [[4, 1]]), false, 6, /나뭇잎을 핥았어요/],
    [hunt([], [3], [[4, 1]]), false, 6, /소리가 났을 뿐인데/],
    [hunt([3], [7], [[8, 1]]), false, 10, /소리가 났을 뿐인데/],
    [hunt([3], [], [[1, 1]]), false, 3, /아무것도 오기 전에/],
    [hunt([3], [3], [[4, 2]]), false, 6, /혀가 꼬이고/],
    [hunt([3], [3], [[4, 1], [8, 1]]), false, 10, /잡고도/],
    [hunt([3], [3], [[1, 1], [2, 1]]), false, 4, /또 뻗었어요/],
    [hunt([3], [3], [[21, 2]]), false, 21, /혀가 꼬이고/],
  ] as [Acts, boolean, number, RegExp][])('2-3 %#', (acts, ok, tick, text) => {
    expect(frog.ending(acts)).toMatchObject({ ok, tick, text: expect.stringMatching(text) })
  })
})

describe('몸이 규칙을 보여준다', () => {
  it('고개는 신호가 온 쪽으로 돌아간 채 머문다', () => {
    for (const t of [3.5, 5, 16.5]) {
      expect(cat.pose(look(true, false, [[3, 1]]), t).turn).toBeCloseTo(-1)
      expect(cat.pose(look(false, true, [[3, 1]]), t).turn).toBeCloseTo(1)
    }
    expect(cat.pose(look(true, false, []), 16.5)).toMatchObject({ turn: 0, perch: 1 })
  })

  it('쉰 틱에만 팔이 굽고, 다음 틱에 다시 편다', () => {
    const acts = hold(true, range(0, 30, [15]))
    const wrist = (t: number) => dog.pose(acts, t).wristX
    expect(wrist(15.5)).toBeLessThan(wrist(14.5) - 30)
    expect(wrist(16.5)).toBe(wrist(14.5))
    expect(dog.pose(acts, 15.5)).toMatchObject({ extend: 0, flex: 1, tongue: 1, shake: 0 })
  })

  it('쉬지 않으면 두 근육이 함께 부풀어 떨린다', () => {
    expect(dog.pose(hold(true, range(0, 30)), 15.5)).toMatchObject({ extend: 1, flex: 1, shake: 1 })
  })

  it('강아지는 세기 시작하는 틱에 손에 닿는다', () => {
    const acts = hold(false, range(0, 30))
    expect(dog.pose(acts, 7.5).run).toBeGreaterThan(0)
    expect(dog.pose(acts, 8).run).toBe(0)
  })

  it('잡힌 파리는 혀끝에 붙어 온다', () => {
    const p = frog.pose(hunt([3], [3], [[5, 1]]), 5.5)
    expect(p.tongue).toBe(1)
    expect([p.flyX, p.flyY]).toEqual([p.tipX, p.tipY])
    expect(frog.pose(hunt([3], [3], []), 21.5).perch).toBe(1)
  })

  it('프레임 사이가 튀지 않는다', () => {
    const keys: Record<string, string[]> = {
      '2-1': ['turn', 'trail', 'awake', 'dizzy', 'bugX', 'bugY', 'bellX'],
      '2-2': ['wristX', 'wristY', 'extend', 'flex', 'dogX', 'dogY', 'tongue'],
      '2-3': ['tongue', 'tipX', 'tipY', 'limp', 'leafX', 'leafY', 'leafTurn'],
    }
    const plays = {
      '2-1': [look(true, false, [[3, 1]]), look(false, true, []), look(true, false, []), look(true, false, range(0, 16)), look(true, false, [[3, 2], [6, 1]]), look(true, false, range(2, 16, [], 2))],
      '2-2': [hold(true, range(0, 30, [15])), hold(false, []), hold(false, range(0, 30, [], 2)), hold(true, range(3, 12))],
      '2-3': [
        hunt([3], [3], [[5, 1]]), hunt([3], [3], [[1, 1]]), hunt([3], [], [[4, 1]]), hunt([3], [], range(4, 21)), hunt([], [3], [[4, 1]]),
        hunt([3], [7], [[4, 1], [8, 1]]), hunt([3], [3], [[4, 2]]), hunt([3], [3], range(0, 21)), hunt([3], [3], [[4, 1], [8, 1]]),
      ],
    }
    const jumps: string[] = []
    for (const [id, list] of Object.entries(plays)) list.forEach((acts, i) => {
      const at = (t: number) => storyOf(id)!.pose(acts, t) as Record<string, number>
      // 빠른 움직임은 잘게 나누면 작아지고, 튀는 곳은 아무리 나눠도 그대로다
      const jumpy = (key: string, t: number, d: number): boolean => {
        if (Math.abs(at(t + d)[key] - at(t)[key]) <= (/X|Y|Turn/.test(key) ? 6 : 0.08)) return false
        return d < 1e-4 || jumpy(key, t, d / 2) || jumpy(key, t + d / 2, d / 2)
      }
      for (let k = 0; k < (acts.end + 1.5) * 50; k++) {
        for (const key of keys[id]) if (jumpy(key, k / 50 - 1, 0.02)) jumps.push(`${id} ${i} ${key} ${k / 50 - 1}`)
      }
    })
    expect(jumps).toEqual([])
  })

  it('참조 해답은 케이스마다 좋은 결말이고, 아무 일도 없으면 짧게 끝난다', () => {
    for (const id of IDS) {
      const level = findLevel(id)!
      level.cases.forEach((_, i) => expect(storyOf(id)!.ending(play(level, level.reference, i)).ok).toBe(true))
    }
    const quiet = look(false, false, [])
    expect(curtain(quiet, cat.ending(quiet))).toBe(5)
  })
})
