import { readFileSync } from 'node:fs'
import { describe, expect, it, test } from 'vitest'
import { Sim } from './sim.ts'
import type { Net } from './types.ts'

interface Vector extends Net {
  name: string
  ticks: number
  inject: Record<string, number[]>
  fired: number[][]
  final: { pot: Record<string, number>; count: Record<string, number> }
}

const file = new URL('../../../unity/Tests/Fixtures/golden.json', import.meta.url)
const { vectors } = JSON.parse(readFileSync(file, 'utf8')) as { vectors: Vector[] }

describe('파이썬 기준 데이터', () => {
  it('42개 벡터, 1637틱이다', () => {
    expect(vectors).toHaveLength(42)
    expect(vectors.reduce((sum, v) => sum + v.fired.length, 0)).toBe(1637)
    for (const v of vectors) expect(v.fired).toHaveLength(v.ticks)
  })

  test.each(vectors)('$name', (v) => {
    const sim = new Sim(v)
    const slot = new Map(v.neurons.map((n, i) => [n.id, i]))
    // 두 번째 바퀴는 reset 이 상태를 남기지 않는지 확인한다
    for (let round = 0; round < 2; round++) {
      sim.reset()
      const fired: number[][] = []
      for (let t = 0; t < v.ticks; t++) {
        for (const id of v.inject[t] ?? []) sim.inject(id)
        sim.step()
        const frame = sim.frame()
        fired.push(v.neurons.filter((_, i) => frame.fired[i]).map((n) => n.id).sort((a, b) => a - b))
      }
      expect(fired).toEqual(v.fired)
      expect(sim.tick).toBe(v.ticks)

      const { pot, count } = sim.frame()
      const pick = (values: number[], ids: object) =>
        Object.fromEntries(Object.keys(ids).map((id) => [id, values[slot.get(Number(id))!]]))
      expect(pick(pot, v.final.pot)).toEqual(v.final.pot)
      expect(pick(count, v.final.count)).toEqual(v.final.count)
    }
  })
})
