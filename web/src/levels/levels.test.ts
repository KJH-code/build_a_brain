import { readFileSync } from 'node:fs'
import { describe, expect, it, test } from 'vitest'
import { newBoard } from '../core/circuit.ts'
import { loadOnto } from '../core/codec.ts'
import { expected, grade, par } from '../core/grade.ts'
import type { Device, Expect, LevelDef, Score } from '../core/types.ts'
import { Build } from './build.ts'
import { LEVELS, findLevel } from './index.ts'

interface Original {
  id: string
  name: string
  grid: { cols: number; rows: number }
  settle: number
  end: number
  inputs: Omit<Device, 'title'>[]
  outputs: Omit<Device, 'title'>[]
  earliest: Record<string, number>
  cases: { inputs: Record<string, number[]>; want: Record<string, Expect> }[]
  par: Score
}

const file = new URL('../../../unity/Assets/Reflex/Resources/levels.json', import.meta.url)
const originals = (JSON.parse(readFileSync(file, 'utf8')) as { levels: Original[] }).levels

const place = ({ name, gx, gy }: Omit<Device, 'title'>) => ({ name, gx, gy })

/** 참조 해답과 구조가 다른 해답 */
const variants: Record<string, (b: Build) => void> = {
  '1-1': (b) => b.chain('eye', 'lid', 3, 1, 1),
  '1-2': (b) => b.chain('skin', 'hand', 6, 1, 1),
  '1-3': (b) => {
    b.bias('pace', 0, 1)
    b.chain('pace', 'beat', 2, 1, 1)
  },
  '2-1': (b) => {
    b.neuron('any', 2, 2)
    b.excite('eye', 'any')
    b.excite('ear', 'any')
    b.excite('any', 'turn')
  },
  '2-2': (b) => {
    b.bias('hold', 1, 1)
    b.neuron('relay', 3, 2)
    b.excite('hold', 'relay')
    b.inhibit('flex', 'relay')
    b.excite('relay', 'extend')
  },
  '2-3': (b) => {
    b.neuron('both', 3, 2)
    b.bias('hold', 2, 4)
    b.excite('eye', 'both')
    b.excite('ear', 'both')
    b.inhibit('hold', 'both')
    b.chain('both', 'react', 1, 4, 2)
  },
  '3-1': (b) => {
    b.neuron('both', 6, 2)
    b.bias('hold', 6, 4)
    b.chain('eye', 'both', 5, 1, 1)
    b.chain('ear', 'both', 1, 1, 3)
    b.inhibit('hold', 'both')
    b.excite('both', 'react')
  },
  '3-2': (b) => {
    b.neuron('gate', 2, 1)
    b.delay('later', 3, 1, 2)
    b.excite('touch', 'gate')
    b.inhibit('gate', 'gate')
    b.excite('gate', 'later')
    b.excite('later', 'out')
  },
}

describe('원본 레벨과 비교', () => {
  it('8개가 원본 순서대로 맨 앞에 있다', () => {
    expect(originals).toHaveLength(8)
    expect(LEVELS.slice(0, 8).map((lv) => lv.id)).toEqual(originals.map((lv) => lv.id))
  })

  test.each(originals)('$id $name', (o) => {
    const lv = findLevel(o.id)!
    expect(lv.name).toBe(o.name)
    expect({ cols: lv.cols, rows: lv.rows }).toEqual(o.grid)
    expect([lv.settle, lv.end, lv.earliest]).toEqual([o.settle, o.end, o.earliest])
    expect(lv.inputs.map(place)).toEqual(o.inputs)
    expect(lv.outputs.map(place)).toEqual(o.outputs)
    expect(lv.cases.map((c) => c.inputs)).toEqual(o.cases.map((c) => c.inputs))
    expect(expected(lv)).toEqual(o.cases.map((c) => c.want))
    expect(par(lv)).toEqual(o.par)
  })

  test.each(originals)('$id 구조가 다른 해답도 통과한다', ({ id }) => {
    const lv = findLevel(id)!
    const b = new Build(lv)
    variants[id](b)
    const result = grade(lv, b.circuit)
    expect(result.score).not.toEqual(par(lv))
    expect(result.ok).toBe(true)
  })
})

describe.each(LEVELS)('$id', (lv: LevelDef) => {
  it('참조 해답은 통과하고 빈 판은 실패한다', () => {
    expect(grade(lv, lv.reference)).toMatchObject({ ok: true, score: par(lv) })
    expect(grade(lv, newBoard(lv)).ok).toBe(false)
  })

  it('참조 해답은 레벨이 주는 도구만 쓴다', () => {
    expect(loadOnto(lv, lv.reference)).not.toBeNull()
  })

  it('글이 빠짐없이 있다', () => {
    expect(lv.id.startsWith(`${lv.chapter}-`)).toBe(true)
    expect(lv.hints.length).toBeGreaterThanOrEqual(2)
    expect(lv.hints.length).toBeLessThanOrEqual(4)
    const titles = [...lv.inputs, ...lv.outputs].map((d) => d.title)
    const texts = [lv.name, lv.desc, lv.learned, ...lv.hints, ...titles, ...lv.cases.map((c) => c.note)]
    for (const text of texts) {
      expect(text.trim()).not.toBe('')
      expect(text).not.toMatch(/뇌/)
    }
  })

  it('글은 모두 해요체다', () => {
    for (const text of [lv.desc, lv.learned, ...lv.hints, ...lv.cases.map((c) => c.note)]) {
      for (const sentence of text.split(/[.?!](?:\s+|$)/).filter(Boolean)) {
        // 문장이 아닌 것은 "A = 3", "2 x 3 = 6" 같은 식뿐이다
        expect(sentence).toMatch(/요$|^[AB\d]+( [-x=] [AB\d]+)+$/)
      }
      expect(text).not.toMatch(/주세요|!/)
    }
    for (const text of [lv.desc, lv.learned]) expect(text).not.toContain('보세요')
    for (const hint of lv.hints) expect(hint.split('보세요').length).toBeLessThanOrEqual(2)
  })

  it('숫자 뒤의 조사는 읽는 소리에 맞는다', () => {
    for (const text of [lv.desc, lv.learned, ...lv.hints, ...lv.cases.map((c) => c.note)]) {
      expect(text).not.toMatch(/[013678](가|를|는|와|예요)(?![가-힣])/)
      expect(text).not.toMatch(/[2459](이|을|은|과|이에요)(?![가-힣])/)
    }
  })
})

describe('채점', () => {
  it('너무 일찍 도착하면 개수가 맞아도 실패하고 출력 이름을 알려준다', () => {
    const lv = findLevel('1-2')!
    const b = new Build(lv)
    b.chain('skin', 'hand', 4, 1, 1)
    const { ok, cases } = grade(lv, b.circuit)
    expect(ok).toBe(false)
    expect(cases[0]).toEqual({
      ok: false, early: ['hand'], got: { hand: { count: 1, first: 7 } }, want: { hand: { count: 1, first: 8 } },
    })
  })

  it('settle 전의 출력은 세지 않지만 첫 도착으로는 친다. end 틱은 센다', () => {
    const lv: LevelDef = {
      ...findLevel('1-1')!, settle: 5, end: 8, cases: [{ inputs: { eye: [1, 6] }, note: '' }],
    }
    expect(expected(lv)).toEqual([{ lid: { count: 1, first: 3 } }])
  })

  it('장치가 빠진 회로도 예외 없이 채점한다', () => {
    const lv = findLevel('1-1')!
    const { ok, cases } = grade(lv, { nodes: [], wires: [], nextId: 1 })
    expect(ok).toBe(false)
    expect(cases[0].got).toEqual({ lid: { count: 0, first: null } })
  })
})

describe('Build', () => {
  const b = () => new Build(findLevel('1-1')!)
  it('조립 실수를 바로 알린다', () => {
    expect(() => b().neuron('eye', 1, 0)).toThrow('이름')
    expect(() => b().neuron('a', 0, 1)).toThrow('놓을 수 없다')
    expect(() => b().excite('eye', 'nobody')).toThrow('이을 수 없다')
    expect(() => b().excite('eye', 'lid.take')).toThrow('이을 수 없다')
  })
})
