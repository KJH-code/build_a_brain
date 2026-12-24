import { score } from './circuit.ts'
import { expand } from './expand.ts'
import { runTrace } from './trace.ts'
import type { CaseResult, Circuit, Expect, GradeResult, LevelDef, OutputResult, Score } from './types.ts'

/** 레벨의 모든 케이스를 돌려 출력별 개수와 첫 도착 틱을 얻는다. */
function runCases(level: LevelDef, circuit: Circuit): Record<string, OutputResult>[] {
  const { net, map } = expand(circuit)
  const outputs = level.outputs.map(({ name }) => {
    const node = circuit.nodes.find((n) => n.locked && n.kind === 'output' && n.label === name)
    return { name, id: node && map.get(node.id)?.all[0] }
  })

  return level.cases.map(({ inputs }) => {
    const { frames, slot } = runTrace(net, inputs, level.end)
    const results: Record<string, OutputResult> = {}
    for (const { name, id } of outputs) {
      const result: OutputResult = { count: 0, first: null }
      const i = id === undefined ? undefined : slot.get(id)
      if (i !== undefined) {
        frames.forEach(({ recv }, t) => {
          if (recv[i] <= 0) return
          result.first ??= t
          if (t >= level.settle) result.count += recv[i]
        })
      }
      results[name] = result
    }
    return results
  })
}

const expectedCache = new WeakMap<LevelDef, Record<string, Expect>[]>()

/** 케이스별 기대 출력. 참조 해답을 실행해서 얻는다. */
export function expected(level: LevelDef): Record<string, Expect>[] {
  let want = expectedCache.get(level)
  if (!want) {
    want = runCases(level, level.reference)
    expectedCache.set(level, want)
  }
  return want
}

/** 기준 기록 = 참조 해답의 점수 */
export function par(level: LevelDef): Score {
  return score(level.reference)
}

/** 개수가 다르거나 너무 일찍 도착하면 실패다. 첫 도착 틱이 다른 것만으로는 실패가 아니다. */
export function grade(level: LevelDef, circuit: Circuit): GradeResult {
  const wants = expected(level)
  const cases = runCases(level, circuit).map((got, i): CaseResult => {
    const want = wants[i]
    const names = level.outputs.map((d) => d.name)
    const early = names.filter((name) => {
      const { first } = got[name]
      const earliest = level.earliest[name]
      return first !== null && earliest !== undefined && first < earliest
    })
    const ok = early.length === 0 && names.every((name) => got[name].count === want[name].count)
    return { ok, got, want, early }
  })
  return { ok: cases.every((c) => c.ok), cases, score: score(circuit) }
}
