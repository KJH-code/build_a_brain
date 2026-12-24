import type { LevelDef } from '../core/types.ts'

const NAMES: Record<number, string> = {
  1: '전달과 지연',
  2: '억제',
  3: '정렬',
  4: '기억',
  5: '계산',
}

export interface Chapter {
  number: number
  name: string
  levels: LevelDef[]
}

/** 진행 순서를 지키며 장으로 묶는다 */
export function groupChapters(levels: readonly LevelDef[]): Chapter[] {
  const chapters: Chapter[] = []
  for (const level of levels) {
    let chapter = chapters.find((c) => c.number === level.chapter)
    if (!chapter) {
      chapter = { number: level.chapter, name: NAMES[level.chapter] ?? '', levels: [] }
      chapters.push(chapter)
    }
    chapter.levels.push(level)
  }
  return chapters
}
