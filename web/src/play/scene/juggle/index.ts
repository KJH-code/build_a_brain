import type { Acts } from '../acts.ts'
import { type Noise, eachTime } from '../sounds.ts'
import type { Story } from '../stories.ts'
import { JuggleArt } from './JuggleArt.tsx'
import { ending, poseOf, say } from './juggle.ts'
import { drawOf } from './juggleRig.ts'
import { planOf } from './plan.ts'

const thrown = eachTime('out', 'throw')

/** 던지는 소리와 놓친 공이 떨어지는 소리 */
const sounds = (acts: Acts): Noise[] => [
  ...thrown(acts),
  ...planOf(acts).balls.flatMap(({ fate }): Noise[] => (fate?.kind === 'drop' ? [{ t: fate.t, name: 'drop' }] : [])),
]

/** known: 갈매기가 언제 올지 아는가. 알면 멀리서부터 보인다 */
function stage(done: string, known: boolean): Story {
  const pose = poseOf(known)
  return { pose, ending, say, sounds, done, Art: JuggleArt, draw: drawOf(pose) }
}

/** 4-3 ~ 4-5: 공 돌리기 */
export const juggle: Record<string, Story> = {
  '4-3': stage('공을 모두 돌렸어요', false),
  '4-4': stage('갈매기 몫을 떼어 줬어요', true),
  '4-5': stage('갈매기가 언제 와도 괜찮아요', false),
}
