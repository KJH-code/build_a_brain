import type { ComponentType } from 'react'
import type { Cue } from '../logic/tempo.ts'
import type { Acts, Ending } from './acts.ts'
import { chapter1 } from './chapter1.ts'
import { chapter2 } from './chapter2/index.ts'
import { chapter3 } from './chapter3/index.ts'
import { grip } from './grip/index.ts'
import { hamster } from './hamster/index.ts'
import { juggle } from './juggle/index.ts'
import type { Rig } from './rig.ts'
import type { Noise } from './sounds.ts'

/** 레벨 하나의 장면. pose 의 값은 모두 수다 */
export interface Story {
  /** 몸이 내는 소리들. 실패하는 소리는 ending 의 fall 에 따로 난다 */
  sounds(acts: Acts): Noise[]
  /** 모두 통과했을 때의 제목 */
  done: string
  pose(acts: Acts, time: number): object
  ending(acts: Acts): Ending
  /** 이 틱에 무슨 일이 있는지 */
  say(acts: Acts, tick: number): string
  /** 그림. 움직이는 조각에는 data-part 를 붙인다 */
  Art: ComponentType
  /** time(틱 + 위상)의 자세로 그림을 고친다. 프레임마다 불린다 */
  draw(rig: Rig, acts: Acts, time: number): void
}

/** 레벨 id -> 장면 */
export const STORIES: Record<string, Story> = { ...chapter1, ...chapter2, ...chapter3, ...grip, ...juggle, ...hamster }

/** 신호가 하나도 없는 케이스를 보여주는 길이. 공연에서 1초쯤이다 */
const QUIET = 5

/** 신호가 들어오고 나간 틱 */
const beatsOf = ({ inputs, outputs }: Acts): number[] => (
  [...Object.values(inputs).flat(), ...Object.values(outputs).flat().map(({ t }) => t)]
)

/** 공연에서 멈출 틱. 나쁜 결말은 그 자리에서, 좋은 결말은 마지막 신호의 움직임이 끝난 뒤에 멈춘다 */
export function curtain(acts: Acts, finish: Ending): number {
  if (!finish.ok) return finish.tick
  const came = Math.max(0, ...Object.values(acts.inputs).flat())
  const answered = Math.max(0, ...Object.values(acts.outputs).flat().map(({ t }) => t))
  // 신호가 온 뒤로 아무 일도 없는 것이 답이면, 정말 없는지 볼 만큼 기다린다
  return Math.min(acts.end, answered > came ? answered + 2 : came + QUIET)
}

/** 공연에서 케이스 하나를 보여주는 법 */
export function cueOf(acts: Acts, finish: Ending): Cue {
  const stop = curtain(acts, finish)
  return { stop, beats: beatsOf(acts), turn: finish.ok ? stop : finish.fall ?? finish.tick }
}

/** 모두 통과한 뒤에 남겨 둘 케이스: 몸이 가장 많이 움직인 것. 마지막 케이스는 아무 일도 없을 때가 많다 */
export function bowOf(plays: readonly Acts[]): number {
  const done = plays.map(({ want }) => Object.values(want).reduce((sum, n) => sum + n, 0))
  return done.lastIndexOf(Math.max(...done))
}

export const storyOf = (levelId: string): Story => STORIES[levelId]
