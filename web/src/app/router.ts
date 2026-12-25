import { encodeCircuit } from '../core/codec.ts'
import type { Circuit } from '../core/types.ts'
import { HOSTED } from '../hosted.ts'

/*
 * 주소:  #/                       지도
 *        #/level/2-3              레벨
 *        #/level/2-3/s/<코드>     공유받은 회로
 *        #/sandbox                자유 편집
 *        #/sandbox/s/<코드>       공유받은 자유 편집 회로
 *        #map  #level-2-3  #sandbox    아티팩트 안에서 쓰는 주소. 밖의 주소창에 이어지는 모양이 이것뿐이다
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
  if (path === '' || path === '/' || path === 'map') return { name: 'map' }
  if (path === 'sandbox') return { name: 'sandbox', code: null }
  const plain = /^level-([^/]+)$/.exec(path)?.[1]
  if (plain) return { name: 'level', id: plain, code: null }

  const share = /^(.*?)\/s(?:\/(.*))?$/s.exec(path)
  const code = share ? share[2] ?? '' : null
  const place = (share ? share[1] : path).replace(/\/$/, '')
  if (place === '/sandbox') return { name: 'sandbox', code }
  const id = /^\/level\/([^/]+)$/.exec(place)?.[1]
  return id ? { name: 'level', id, code } : { name: 'unknown' }
}

export const mapPath = HOSTED ? 'map' : '/'
export const sandboxPath = HOSTED ? 'sandbox' : '/sandbox'
export const levelPath = (id: string) => (HOSTED ? `level-${id}` : `/level/${encodeURIComponent(id)}`)

/** 공유 코드에 적는 자리. 어느 빌드에서나 같다 */
const sharePath = (levelId: string | null) => (levelId === null ? '/sandbox' : `/level/${encodeURIComponent(levelId)}`)

/** 지금 열린 주소(하위 경로 포함)를 기준으로 만든 절대 주소 */
export function shareUrl(currentHref: string, levelId: string | null, circuit: Circuit): string {
  return `${currentHref.split('#')[0]}#${sharePath(levelId)}/s/${encodeCircuit(circuit)}`
}

/** 링크를 쓸 수 없는 곳에서 주고받는 글 */
export const shareCode = (levelId: string | null, circuit: Circuit) => (
  `reflex${sharePath(levelId)}/s/${encodeCircuit(circuit)}`
)

/** 붙여 넣은 글에서 공유 코드나 공유 링크를 찾아 여는 주소로 바꾼다. 없으면 null */
export function findShare(text: string): string | null {
  return /\/(?:sandbox|level\/[^/\s]+)\/s\/[^\s"'<>]+/.exec(text)?.[0] ?? null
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
