import type { LevelDef } from '../core/types.ts'
import { storyOf } from './scene/stories.ts'

/** 몸이 움직이는 장면과 소리, 손맛을 넣은 레벨인가. 장면이 있는 레벨에서만 켠다 */
export const isLively = (level: Pick<LevelDef, 'id'>): boolean => storyOf(level.id) !== null
