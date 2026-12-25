import { useSyncExternalStore } from 'react'
import { cropFree, decodeCircuit, encodeCircuit, loadFree, loadOnto } from '../core/codec.ts'
import type { Circuit } from '../core/types.ts'
import { findLevel } from '../levels/index.ts'
import { SAVE_KEY, SaveStore, type StorageLike } from './storage.ts'

/** 저장소에 손대는 것만으로 예외가 나는 환경이 있다 */
export function openStorage(): StorageLike | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** 이 레벨 판에 얹은 회로. 자유 편집이면 levelId 는 null. 열 수 없으면 null */
export function openCircuit(levelId: string | null, code: string | null): Circuit | null {
  const circuit = code === null ? null : decodeCircuit(code)
  if (!circuit) return null
  if (levelId === null) return loadFree(circuit)
  const level = findLevel(levelId)
  return level ? loadOnto(level, circuit) : circuit
}

/** 고정 장치 말고 플레이어가 놓거나 이은 것이 있는가 */
export function hasWork(circuit: Circuit | null): boolean {
  return circuit !== null && (circuit.wires.length > 0 || circuit.nodes.some((n) => !n.locked))
}

/** 내 저장본의 회로를 읽는다. 자유 편집에 판 밖의 부품이 있으면 판 안의 것만 살린다 */
function readCircuit(levelId: string | null, code: string): string | null {
  if (openCircuit(levelId, code)) return code
  const circuit = levelId === null ? decodeCircuit(code) : null
  return circuit && encodeCircuit(cropFree(circuit))
}

export const store = new SaveStore(openStorage(), readCircuit)

window.addEventListener('pagehide', store.flush)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') store.flush()
  else store.reload()
})
window.addEventListener('storage', (e) => {
  // key 가 null 이면 저장소를 통째로 비운 것이다
  if (e.key === SAVE_KEY || e.key === null) store.reload()
})

export const useSave = () => useSyncExternalStore(store.subscribe, store.getState)
