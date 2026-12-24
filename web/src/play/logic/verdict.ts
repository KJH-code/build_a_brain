import type { CaseResult, Expect, LevelDef } from '../../core/types.ts'

/** 이 케이스에서 바라는 것: "눈꺼풀 1번" */
export function wantText(level: Pick<LevelDef, 'outputs'>, want: Record<string, Expect>): string {
  return level.outputs.map(({ name, title }) => `${title} ${want[name].count}번`).join(', ')
}

/** 실패한 이유를 문장으로. 통과한 케이스면 빈 배열 */
export function reasons(
  level: Pick<LevelDef, 'outputs' | 'earliest' | 'settle' | 'end'>, result: CaseResult,
): string[] {
  const when = level.settle > 0 ? `${level.settle}틱부터 ${level.end}틱까지 ` : ''
  return level.outputs.flatMap(({ name, title }) => {
    const got = result.got[name]
    const want = result.want[name]
    const lines: string[] = []
    if (got.count !== want.count) {
      const hope = want.count === 0 ? '오지 않아야' : `${want.count}번 와야`
      const fact = got.count === 0 ? '한 번도 오지 않았어요' : `${got.count}번 왔어요`
      lines.push(`${when}${title}에 ${hope} 하는데 ${fact}`)
    }
    if (result.early.includes(name)) {
      lines.push(`${title}에 ${level.earliest[name]}틱보다 빠른 ${got.first}틱에 도착했어요`)
    }
    return lines
  })
}
