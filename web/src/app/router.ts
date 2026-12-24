import { encodeCircuit } from '../core/codec.ts'
import type { Circuit } from '../core/types.ts'

/*
 * 주소:  #/                       지도
 *        #/level/2-3              레벨
 *        #/level/2-3/s/<코드>     공유받은 회로
 *        #/sandbox                자유 편집
 *        #/sandbox/s/<코드>       공유받은 자유 편집 회로
 * 여기서는 모양만 해석한다. 레벨이 있는지, 코드가 열리는지는 화면이 정한다.
 */
export type Route =
  | { name: 'map' }
  | { name: 'level'; id: string; code: string | null }
  | { name: 'sandbox'; code: string | null }
  | { name: 'unknown' }

export function parseHash(hash: string): Route {
  let path = hash.replace(/^#/, '')
  try {
    // 메신저가 주소를 퍼센트 부호로 바꿔 놓는 경우가 있다
    path = decodeURIComponent(path)
  } catch {
    return { name: 'unknown' }
  }
  if (path === '' || path === '/') return { name: 'map' }

  const share = /^(.*?)\/s(?:\/(.*))?$/s.exec(path)
  const code = share ? share[2] ?? '' : null
  const place = (share ? share[1] : path).replace(/\/$/, '')
  if (place === '/sandbox') return { name: 'sandbox', code }
  const id = /^\/level\/([^/]+)$/.exec(place)?.[1]
  return id ? { name: 'level', id, code } : { name: 'unknown' }
}

export const mapPath = '/'
export const sandboxPath = '/sandbox'
export const levelPath = (id: string) => `/level/${encodeURIComponent(id)}`

/** 지금 열린 주소(하위 경로 포함)를 기준으로 만든 절대 주소 */
export function shareUrl(currentHref: string, path: string, circuit: Circuit): string {
  return `${currentHref.split('#')[0]}#${path}/s/${encodeCircuit(circuit)}`
}

// ---------- 방문 기록 ----------

/** 방문 기록 한 칸. 몇 번째 칸인지와, 뒤쪽에서 가장 가까운 지도가 몇 번째 칸인지 */
export interface Place {
  index: number
  map: number | null
}

export function nextPlace(prev: Place, prevHash: string): Place {
  return {
    index: prev.index + 1,
    map: parseHash(prevHash).name === 'map' ? prev.index : prev.map,
  }
}

export function readPlace(state: unknown): Place | null {
  const place = (state as { reflex?: Partial<Place> } | null)?.reflex
  if (!place || !Number.isInteger(place.index)) return null
  return { index: place.index!, map: Number.isInteger(place.map) ? place.map! : null }
}
