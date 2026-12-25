import { ArmArt } from './ArmArt.tsx'
import * as arm from './arm.ts'
import { drawArm } from './armRig.ts'
import { EyeArt } from './EyeArt.tsx'
import * as eye from './eye.ts'
import { drawEye } from './eyeRig.ts'
import { HeartArt } from './HeartArt.tsx'
import * as heart from './heart.ts'
import { drawHeart } from './heartRig.ts'
import { eachTime } from './sounds.ts'
import type { Story } from './stories.ts'

export const chapter1: Record<string, Story> = {
  '1-1': { ...eye, sounds: eachTime('lid', 'blink'), done: '눈을 지켰어요', Art: EyeArt, draw: drawEye },
  '1-2': { ...arm, sounds: eachTime('hand', 'slap'), done: '모기를 잡았어요', Art: ArmArt, draw: drawArm },
  '1-3': { ...heart, sounds: eachTime('beat', 'beat'), done: '심장이 뛰어요', Art: HeartArt, draw: drawHeart },
}
