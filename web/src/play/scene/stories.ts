import type { SoundName } from '../sound.ts'
import type { Acts, Ending } from './acts.ts'
import * as arm from './arm.ts'
import * as eye from './eye.ts'
import * as heart from './heart.ts'

/** 레벨 하나의 장면. pose 의 값은 모두 수다 */
export interface Story {
  /** 몸을 움직이는 출력의 이름 */
  output: string
  sound: SoundName
  /** 모두 통과했을 때의 제목 */
  done: string
  pose(acts: Acts, time: number): object
  ending(acts: Acts): Ending
  /** 이 틱에 무슨 일이 있는지 */
  say(acts: Acts, tick: number): string
}

const STORIES: Record<string, Story> = {
  '1-1': { ...eye, output: 'lid', sound: 'blink', done: '눈을 지켰어요' },
  '1-2': { ...arm, output: 'hand', sound: 'slap', done: '모기를 잡았어요' },
  '1-3': { ...heart, output: 'beat', sound: 'beat', done: '심장이 뛰어요' },
}

/** 신호가 하나도 없는 케이스를 보여주는 길이. 공연에서 1초쯤이다 */
const QUIET = 5

/** 공연에서 멈출 틱. 나쁜 결말은 그 자리에서, 좋은 결말은 마지막 신호의 움직임이 끝난 뒤에 멈춘다 */
export function curtain(acts: Acts, finish: Ending): number {
  if (!finish.ok) return finish.tick
  const ticks = [...Object.values(acts.inputs).flat(), ...Object.values(acts.outputs).flat().map(({ t }) => t)]
  return Math.min(acts.end, ticks.length === 0 ? QUIET : Math.max(...ticks) + 2)
}

export const storyOf = (levelId: string): Story | null => STORIES[levelId] ?? null
