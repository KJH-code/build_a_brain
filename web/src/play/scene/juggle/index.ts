import type { Story } from '../stories.ts'
import { JuggleArt } from './JuggleArt.tsx'
import { ending, poseOf, say } from './juggle.ts'
import { drawOf } from './juggleRig.ts'

/** known: 갈매기가 언제 올지 아는가. 알면 멀리서부터 보인다 */
function stage(done: string, known: boolean): Story {
  const pose = poseOf(known)
  return { pose, ending, say, sounds: { out: 'throw' }, done, Art: JuggleArt, draw: drawOf(pose) }
}

/** 4-3 ~ 4-5: 공 돌리기 */
export const juggle: Record<string, Story> = {
  '4-3': stage('공을 모두 돌렸어요', false),
  '4-4': stage('갈매기 몫을 떼어 줬어요', true),
  '4-5': stage('갈매기가 언제 와도 괜찮아요', false),
}
