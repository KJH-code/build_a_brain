import { useCallback, useEffect, useRef, useState } from 'react'
import { emptyCircuit, newBoard } from '../core/circuit.ts'
import type { Circuit } from '../core/types.ts'
import { findLevel } from '../levels/index.ts'
import { sameCircuit } from './storage.ts'
import { openCircuit, store } from './store.ts'

/** 저장된 회로 코드. 자유 편집이면 levelId 는 null */
const savedCode = (levelId: string | null) => (levelId === null ? store.sandbox() : store.record(levelId).circuit)

/** 지금 저장된 회로로 열었을 때 보일 판 */
function savedBoard(levelId: string | null): Circuit {
  const saved = openCircuit(levelId, savedCode(levelId))
  const level = levelId === null ? undefined : findLevel(levelId)
  return saved ?? (level ? newBoard(level) : emptyCircuit())
}

/**
 * 내 회로를 열고, 다른 탭이 그 회로를 바꾸면 새 회로로 다시 연다. round 를 편집 화면의 key 로 쓴다.
 * 다른 탭에서 진행을 지웠을 때도 같다: 판을 비운다.
 * 이 탭에 아직 쓰지 않은 편집이 있으면 store 가 그것을 저장된 회로로 치므로 다시 열지 않는다.
 */
export function useSaved(levelId: string | null) {
  const [opened, setOpened] = useState(() => ({ round: 0, circuit: savedBoard(levelId) }))
  const shown = useRef(opened.circuit)
  /** 편집 화면이 보여주는 회로를 적어 둔다. 저장하기 전에 부른다 */
  const show = useCallback((circuit: Circuit) => { shown.current = circuit }, [])

  useEffect(() => {
    const check = () => {
      // 읽을 수 없는 저장이 들어왔다고 보고 있던 회로를 치우지 않는다
      const { damaged, erased } = store.getState()
      if (damaged) return
      // 저장본은 있는데 이 회로만 없으면 지운 것이 아니라 잃은 것이다. 다음 편집이 회로 전체를 다시 저장한다
      if (!erased && savedCode(levelId) === null) return
      const circuit = savedBoard(levelId)
      if (sameCircuit(circuit, shown.current)) return
      shown.current = circuit
      setOpened(({ round }) => ({ round: round + 1, circuit }))
    }
    check()
    return store.subscribe(check)
  }, [levelId])
  useEffect(() => store.flush, [])

  return { ...opened, show }
}
