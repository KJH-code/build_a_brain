import { describe, expect, it } from 'vitest'
import { grade } from '../../core/grade.ts'
import type { Circuit, LevelDef } from '../../core/types.ts'
import { LEVELS } from '../../levels/index.ts'
import { circuits, play } from '../scene/testScene.ts'
import { SPEEDS } from './playhead.ts'
import { type Cue, type Tempo, plan, secondsOf } from './tempo.ts'

const LIMIT = 12

/** 장면이 있든 없든 공연이 보여줄 케이스들. 실패는 가장 긴 경우로, 끝 틱까지 간다고 본다 */
function cuesOf(level: LevelDef, circuit: Circuit): Cue[] {
  const { cases } = grade(level, circuit)
  const fall = cases.findIndex(({ ok }) => !ok)
  return cases.slice(0, fall < 0 ? undefined : fall + 1).map(({ ok }, i) => {
    const acts = play(level, circuit, i)
    const beats = [...Object.values(acts.inputs).flat(), ...Object.values(acts.outputs).flat().map(({ t }) => t)]
    const stop = ok ? Math.min(level.end, beats.length === 0 ? 5 : Math.max(...beats) + 2) : level.end
    return { stop, beats, turn: ok ? stop : stop - 2 }
  })
}
const long = (cues: Cue[], tempos: Tempo[]) => tempos.reduce((sum, tempo, i) => sum + secondsOf(tempo, cues[i].stop), 0)
const speeds = (cue: Cue, tempo: Tempo) => Array.from({ length: cue.stop + 2 }, (_, i) => tempo(i - 1))

describe('공연의 빠르기', () => {
  it.each(LEVELS.map((level) => [level.id, level] as const))('%s: 참조 해답도 흔한 실패도 12초를 넘지 않는다', (_, level) => {
    for (const [name, circuit] of Object.entries(circuits(level))) {
      const cues = cuesOf(level, circuit)
      expect(long(cues, plan(cues)), name).toBeLessThanOrEqual(LIMIT)
    }
  })

  it('1장의 참조 해답은 내내 2배속이다', () => {
    for (const level of LEVELS.filter(({ chapter }) => chapter === 1)) {
      const cues = cuesOf(level, level.reference)
      const tempos = plan(cues)
      expect(new Set(cues.flatMap((cue, i) => speeds(cue, tempos[i])))).toEqual(new Set([2]))
    }
  })

  it('고를 수 있는 속도만 쓰고, 틱 사이에 두 배 넘게 바뀌지 않는다', () => {
    for (const level of LEVELS) {
      const cues = cuesOf(level, level.reference)
      plan(cues).forEach((tempo, i) => {
        const all = speeds(cues[i], tempo)
        expect(all.filter((v) => !SPEEDS.includes(v))).toEqual([])
        all.slice(1).forEach((v, k) => {
          const ratio = v / all[k]
          expect(ratio >= 0.5 && ratio <= 2, `${level.id} 케이스 ${i + 1}, ${k}틱`).toBe(true)
        })
      })
    }
  })

  it('마지막 케이스는 나쁜 일이 벌어지기 세 틱 전부터 끝까지 읽히는 속도다', () => {
    const cue = { stop: 603, beats: [2, 20], turn: 600 }
    const passed = Array.from({ length: 6 }, () => ({ stop: 170, beats: [2, 20, 100, 168], turn: 170 }))
    for (const cues of [[cue], [...passed, cue]]) {
      const last = plan(cues).at(-1)!
      expect([597, 598, 599, 600, 601, 602, 603].map(last)).toEqual(Array(7).fill(2))
      expect(last(300)).toBe(64)
    }
  })

  it('첫 케이스가 가장 느리고, 통과한 다음 케이스들은 느려지지 않는다', () => {
    const cues = Array.from({ length: 9 }, () => ({ stop: 44, beats: [2, 20, 42], turn: 44 }))
    const at = plan(cues).map((tempo) => tempo(20))
    const passed = at.slice(0, -1)
    expect(passed).toEqual([...passed].sort((a, b) => a - b))
    expect(passed.at(-1)).toBeGreaterThan(passed[0])
  })

  it('짧은 케이스도 번쩍하고 지나가지 않는다', () => {
    const cues = [{ stop: 300, beats: [2, 150, 298], turn: 300 }, ...Array.from({ length: 6 }, () => ({ stop: 5, beats: [], turn: 5 }))]
    const tempos = plan(cues)
    tempos.forEach((tempo, i) => expect(secondsOf(tempo, cues[i].stop)).toBeGreaterThanOrEqual(0.4))
  })

  it('케이스가 없거나, 신호가 없거나, 시작하자마자 멈추거나, 감당 못 하게 길어도 값이 있다', () => {
    expect(plan([])).toEqual([])
    const odd: Cue[] = [{ stop: 0, beats: [], turn: 0 }, { stop: 0, beats: [0, 900], turn: -5 }]
    for (const cues of [odd, Array.from({ length: 40 }, () => ({ stop: 600, beats: [], turn: 600 }))]) {
      plan(cues).forEach((tempo, i) => {
        for (const v of [tempo(-1), tempo(cues[i].stop), tempo(9999)]) expect(SPEEDS).toContain(v)
      })
    }
  })
})
