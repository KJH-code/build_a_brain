import type { LevelDef } from '../core/types.ts'

/** 몸이 움직이는 장면과 소리, 손맛을 넣은 레벨인가. 1장에서 먼저 해 보고 넓힌다 */
export const isLively = (level: Pick<LevelDef, 'chapter'>): boolean => level.chapter === 1
