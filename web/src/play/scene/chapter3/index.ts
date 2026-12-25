import { eachTime } from '../sounds.ts'
import type { Story } from '../stories.ts'
import { ScratchArt } from './ScratchArt.tsx'
import * as scratch from './scratch.ts'
import { drawScratch } from './scratchRig.ts'
import { StormArt } from './StormArt.tsx'
import * as storm from './storm.ts'
import { drawStorm } from './stormRig.ts'

/** 3-1, 3-2: 강아지 */
export const chapter3: Record<string, Story> = {
  '3-1': { pose: storm.pose, ending: storm.ending, say: storm.say, sounds: eachTime('react', 'hide'), done: '천둥을 알아챘어요', Art: StormArt, draw: drawStorm },
  '3-2': { pose: scratch.pose, ending: scratch.ending, say: scratch.say, sounds: eachTime('out', 'kick'), done: '배가 시원해졌어요', Art: ScratchArt, draw: drawScratch },
}
