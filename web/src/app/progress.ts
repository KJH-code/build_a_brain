import type { LevelDef, Score } from '../core/types.ts'

/** 음수면 a 가 더 좋다. 뉴런이 적은 쪽, 같으면 시냅스가 적은 쪽 */
export function compareScore(a: Score, b: Score): number {
  return a.neurons - b.neurons || a.synapses - b.synapses
}

export function betterScore(a: Score | null, b: Score | null): Score | null {
  if (!a || !b) return a ?? b
  return compareScore(b, a) < 0 ? b : a
}

type Listed = Pick<LevelDef, 'id'>

/** 앞에 못 깬 레벨이 이 수를 넘으면 잠긴다. 막혔을 때 하나는 건너뛸 수 있다 */
const SKIPS = 1

/** 열려 있는 레벨의 id. 이미 깬 레벨은 항상 열려 있다 */
export function openLevels(levels: readonly Listed[], isCleared: (id: string) => boolean): Set<string> {
  const open = new Set<string>()
  let missed = 0
  for (const { id } of levels) {
    const cleared = isCleared(id)
    if (cleared || missed <= SKIPS) open.add(id)
    if (!cleared) missed++
  }
  return open
}

/** 다음에 할 레벨: 아직 못 깬 첫 레벨. 다 깼으면 null */
export function nextLevel<T extends Listed>(levels: readonly T[], isCleared: (id: string) => boolean): T | null {
  return levels.find((lv) => !isCleared(lv.id)) ?? null
}
