import type { Circuit, Expect, LevelDef } from '../../core/types.ts'
import type { Recording } from '../logic/recording.ts'
import { type Mark, device, marksOf } from '../logic/rows.ts'

/** 엔진 기록에서 뽑은 사실. 장면은 이것만 보고 움직인다 */
export interface Acts {
  /** 입력 이름 -> 발화한 틱 */
  readonly inputs: Record<string, number[]>
  /** 출력 이름 -> 받은 틱과 그 틱에 받은 개수 */
  readonly outputs: Record<string, Mark[]>
  readonly settle: number
  readonly end: number
  /** 출력 이름 -> 이보다 먼저 받으면 실패 */
  readonly earliest: Record<string, number>
  /** 출력 이름 -> 관찰 창 안에서 받아야 하는 개수 */
  readonly want: Record<string, number>
}

export interface Ending {
  /** grade() 의 그 케이스와 언제나 같다 */
  ok: boolean
  /** 결말이 눈에 보이는 틱 */
  tick: number
  /** 나쁜 일이 벌어지는 틱. 없으면 tick 과 같다. 소리는 이때 난다 */
  fall?: number
  text: string
}

type ActLevel = Pick<LevelDef, 'inputs' | 'outputs' | 'settle' | 'end' | 'earliest'>

export function actsOf(level: ActLevel, circuit: Circuit, rec: Recording, want: Record<string, Expect>): Acts {
  const marks = (kind: 'input' | 'output', name: string) => marksOf(rec, device(circuit, kind, name))
  return {
    inputs: Object.fromEntries(level.inputs.map(({ name }) => [name, marks('input', name).map((m) => m.t)])),
    outputs: Object.fromEntries(level.outputs.map(({ name }) => [name, marks('output', name)])),
    settle: level.settle,
    end: level.end,
    earliest: level.earliest,
    want: Object.fromEntries(level.outputs.map(({ name }) => [name, want[name].count])),
  }
}

/** 채점이 세는 것: 관찰 창 안에서 받은 것 */
export const counted = (acts: Acts, name: string): Mark[] => (
  acts.outputs[name].filter(({ t }) => t >= acts.settle && t <= acts.end)
)

export const total = (marks: readonly Mark[]): number => marks.reduce((sum, { n }) => sum + n, 0)

/** 세어서 k 번째 신호가 온 틱 (1부터) */
export function tickOf(marks: readonly Mark[], k: number): number {
  let sum = 0
  return marks.find(({ n }) => (sum += n) >= k)!.t
}
