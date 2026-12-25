import { describe, expect, it } from 'vitest'
import { findLevel } from '../../../levels/index.ts'
import type { Acts } from '../acts.ts'
import { testScene } from '../testScene.ts'
import * as scratch from './scratch.ts'
import * as storm from './storm.ts'

testScene('3-1')
testScene('3-2')

type Hits = [t: number, n?: number][]
const acts = (id: string, inputs: Acts['inputs'], name: string, hits: Hits, want: number): Acts => {
  const { settle, end, earliest } = findLevel(id)!
  return { inputs, outputs: { [name]: hits.map(([t, n = 1]) => ({ t, n })) }, settle, end, earliest, want: { [name]: want } }
}

describe('천둥과 담요', () => {
  const STORM = { eye: [3], ear: [7] }
  const CAR = { eye: [3], ear: [] }
  const POT = { eye: [], ear: [7] }
  const BOTH = { eye: [3], ear: [16] }
  const at = (inputs: Acts['inputs'], hits: Hits) => acts('3-1', inputs, 'react', hits, inputs === STORM ? 1 : 0)

  it.each([
    [STORM, [[9]], true, 9, '천둥소리에 담요 밑으로 쏙 숨었어요'],
    [STORM, [[0]], true, 7, '천둥이 울리기 전에 미리 담요 밑에 숨었어요'],
    [STORM, [[30]], true, 30, '털이 곤두섰다가 뒤늦게 담요 밑으로 숨었어요'],
    [STORM, [], false, 12, '천둥이 치는데 숨지 못해 털이 곤두섰어요'],
    [STORM, [[5], [9]], false, 11, '한 번이면 되는데 자꾸 숨다가 어지러워졌어요'],
    [STORM, [[9, 2]], false, 11, '신호가 겹쳐 너무 세게 숨다가 어지러워졌어요'],
    [CAR, [], true, 30, '지나가는 차의 불빛이라 그대로 앉아 있었어요'],
    [CAR, [[5]], false, 7, '차의 불빛만 보고 숨었다가 머쓱하게 내다봐요'],
    [POT, [[9]], false, 11, '냄비 소리에 숨었다가 머쓱하게 내다봐요'],
    [POT, [[1]], false, 3, '아무 일도 없는데 숨었다가 머쓱하게 내다봐요'],
    [BOTH, [[18]], false, 20, '냄비 소리에 숨었다가 머쓱하게 내다봐요'],
    [BOTH, [[30]], false, 30, '냄비 소리에 숨었다가 머쓱하게 내다봐요'],
  ] as [Acts['inputs'], Hits, boolean, number, string][])('%j %j', (inputs, hits, ok, tick, text) => {
    expect(storm.ending(at(inputs, hits))).toMatchObject({ ok, tick, text })
  })

  it('짝이 맞을 때만 번개와 천둥이고, 아니면 차와 냄비다', () => {
    expect(storm.pose(at(STORM, []), 3.5)).toMatchObject({ flash: 1, car: -1, pot: 0 })
    expect(storm.pose(at(CAR, []), 3.5).flash).toBe(0)
    expect(storm.pose(at(CAR, []), 3.5).car).toBeGreaterThan(0)
    expect(storm.pose(at(POT, []), 7.5)).toMatchObject({ pot: 1, thunder: -1 })
  })

  it('숨은 채로 끝나거나, 잘못 숨었으면 내다본 채로 멈춘다', () => {
    expect(storm.pose(at(STORM, [[9]]), 30.5).hide).toBe(1)
    const wrong = storm.pose(at(CAR, [[5]]), 7.5)
    expect(wrong.peek).toBe(1)
    expect(wrong.hide).toBeLessThan(0.5)
  })
})

describe('배를 긁는 손과 뒷발', () => {
  const LONG = { touch: [2, 3, 4, 5, 6] }
  const ONCE = { touch: [2] }
  const at = (inputs: Acts['inputs'], hits: Hits) => acts('3-2', inputs, 'out', hits, inputs === LONG ? 3 : 1)

  it.each([
    [LONG, [[4], [6], [8]], true, 8, '한 틱씩 쉬어 가며 세 번 차고 흐뭇해졌어요'],
    [LONG, [[4], [5], [6]], true, 6, '쉬는 틱은 고르지 않았지만 모두 세 번 찼어요'],
    [LONG, [[0], [6], [8]], true, 8, '긁기도 전에 발이 나갔지만 모두 세 번 찼어요'],
    [LONG, [[4], [5], [6], [7], [8]], false, 8, '쉬지 않고 차다가 발이 엉켜 나자빠졌어요'],
    [LONG, [[4], [6], [8], [10]], false, 11, '찰 만큼 찬 뒤에 또 차서 발이 엉켰어요'],
    [LONG, [[4, 2], [5, 2]], false, 6, '한꺼번에 여러 신호를 받아 두 발이 엉켰어요'],
    [LONG, [[4], [6]], false, 9, '뒷발이 덜 차서 아직 시원하지 않아요'],
    [LONG, [[20]], false, 20, '뒷발이 덜 차서 아직 시원하지 않아요'],
    [LONG, [], false, 9, '배를 긁어도 뒷발이 꼼짝하지 않았어요'],
    [ONCE, [[4]], true, 4, '한 번 긁자 뒷발이 한 번 까딱했어요'],
    [ONCE, [[4], [6]], false, 7, '한 번 긁었는데 발이 자꾸 나가 엉켰어요'],
  ] as [Acts['inputs'], Hits, boolean, number, string][])('%j %j', (inputs, hits, ok, tick, text) => {
    expect(scratch.ending(at(inputs, hits))).toMatchObject({ ok, tick, text })
  })

  it('찬 만큼 발자국이 남고, 찬 틱에 세우면 발을 다 뻗었다', () => {
    const good = at(LONG, [[4], [6], [8]])
    expect([3.5, 4.5, 6.5, 8.5].map((t) => scratch.pose(good, t).prints)).toEqual([0, 1, 2, 3])
    for (const t of [4.5, 6.5, 8.5]) expect(scratch.pose(good, t).kick).toBe(1)
    expect(scratch.pose(good, 5.5).kick).toBeLessThan(0.1)
  })
})
