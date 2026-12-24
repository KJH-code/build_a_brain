import type { LevelDef } from '../core/types.ts'
import { chapter1 } from './chapter1.ts'
import { chapter2 } from './chapter2.ts'
import { chapter3 } from './chapter3.ts'
import { chapter4 } from './chapter4.ts'
import { chapter5 } from './chapter5.ts'

/** 진행 순서대로 정렬된 전체 레벨 */
export const LEVELS: LevelDef[] = [...chapter1, ...chapter2, ...chapter3, ...chapter4, ...chapter5]

export function findLevel(id: string): LevelDef | undefined {
  return LEVELS.find((lv) => lv.id === id)
}
