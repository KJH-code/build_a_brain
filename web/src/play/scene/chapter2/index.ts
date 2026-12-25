import { eachTime, heldAs } from '../sounds.ts'
import type { Story } from '../stories.ts'
import { CatArt } from './CatArt.tsx'
import * as cat from './cat.ts'
import { drawCat } from './catRig.ts'
import { DogArt } from './DogArt.tsx'
import * as dog from './dog.ts'
import { drawDog } from './dogRig.ts'
import { FrogArt } from './FrogArt.tsx'
import * as frog from './frog.ts'
import { drawFrog } from './frogRig.ts'

/** 2-1 ~ 2-3 */
export const chapter2: Record<string, Story> = {
  '2-1': { ...cat, sounds: eachTime('turn', 'turn'), done: '놓치지 않고 돌아봤어요', Art: CatArt, draw: drawCat },
  '2-2': { ...dog, sounds: heldAs('extend', 'strain', 'release'), done: '버틸 때와 쉴 때를 맞췄어요', Art: DogArt, draw: drawDog },
  '2-3': { ...frog, sounds: eachTime('react', 'tongue'), done: '진짜 파리만 잡았어요', Art: FrogArt, draw: drawFrog },
}
