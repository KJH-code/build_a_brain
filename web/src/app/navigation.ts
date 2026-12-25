import { HOSTED } from '../hosted.ts'
import { mapPath, nextPlace, readPlace, type Place } from './router.ts'

/*
 * 방문 기록의 칸마다 자리를 적어 둔다. "목록"을 누르면 새 칸을 쌓지 않고 지나온 지도로 되돌아간다.
 * 그래서 지도에서 뒤로 가면 방금 나온 레벨이 다시 열리지 않는다.
 */
let hash = window.location.hash
let previous: string | null = null
let here: Place = readPlace(window.history.state) ?? { index: 0, map: null }

const mark = () => window.history.replaceState({ reflex: here }, '')
mark()

window.addEventListener('hashchange', () => {
  const known = readPlace(window.history.state)
  here = known ?? nextPlace(here, hash)
  if (!known) mark()
  previous = hash
  hash = window.location.hash
})

export function subscribeHash(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export const currentHash = () => window.location.hash

/** 바로 전에 보던 주소. 처음 연 화면이면 null */
export const previousHash = () => previous

export function go(path: string) {
  window.location.hash = path
}

export function goToMap() {
  // 아티팩트의 방문 기록에는 바깥 화면의 칸이 섞여 있어 되돌아가지 않는다
  if (HOSTED || here.map === null) go(mapPath)
  else window.history.go(here.map - here.index)
}
