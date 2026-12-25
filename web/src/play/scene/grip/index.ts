import { heldAs } from '../sounds.ts'
import type { Story } from '../stories.ts'
import { BalloonArt } from './BalloonArt.tsx'
import * as balloon from './balloon.ts'
import { drawBalloon } from './balloonRig.ts'
import { FingerArt } from './FingerArt.tsx'
import * as finger from './finger.ts'
import { drawFinger } from './fingerRig.ts'

/** 4-1, 4-2: 쥐는 손 */
export const grip: Record<string, Story> = {
  '4-1': { pose: finger.pose, ending: finger.ending, say: finger.say, sounds: heldAs('out', 'grip', 'release'), done: '손가락을 꼭 잡았어요', Art: FingerArt, draw: drawFinger },
  '4-2': { pose: balloon.pose, ending: balloon.ending, say: balloon.say, sounds: heldAs('out', 'grip', 'release'), done: '쥐고 놓을 줄 알아요', Art: BalloonArt, draw: drawBalloon },
}
