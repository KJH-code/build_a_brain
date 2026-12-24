import type { LevelDef } from '../core/types.ts'

/** 진행 순서대로 정렬된 전체 레벨 */
export const LEVELS: LevelDef[] = []

export function findLevel(id: string): LevelDef | undefined {
  return LEVELS.find((lv) => lv.id === id)
}
