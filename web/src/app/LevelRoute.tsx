import { useCallback, useEffect, useRef, useState } from 'react'
import type { Circuit, LevelDef, Score } from '../core/types.ts'
import { LEVELS } from '../levels/index.ts'
import { PlayScreen } from '../play/PlayScreen.tsx'
import { go, goToMap } from './navigation.ts'
import { levelPath } from './router.ts'
import { SharedFrame } from './SharedFrame.tsx'
import { hasWork, openCircuit, store, useSave } from './store.ts'
import { useShare } from './useShare.tsx'

function nextOf(level: LevelDef): (() => void) | null {
  const next = LEVELS[LEVELS.indexOf(level) + 1]
  return next ? () => go(levelPath(next.id)) : null
}

/** 내 회로로 하는 레벨. 바뀔 때마다 저장한다 */
export function OwnLevel({ level }: { level: LevelDef }) {
  const best = useSave().data.levels.get(level.id)?.best ?? null
  // 처음 열 때 한 번만 읽는다. 저장이 화면을 되돌리지 않는다
  const [initial] = useState(() => openCircuit(level.id, store.record(level.id).circuit))
  const [onShare, shareDialog] = useShare(levelPath(level.id))
  const onChange = useCallback((c: Circuit) => store.saveCircuit(level.id, c), [level])
  const onClear = useCallback((score: Score, c: Circuit) => store.saveClear(level.id, score, c), [level])
  useEffect(() => store.flush, [])

  return (
    <>
      <PlayScreen
        level={level}
        initial={initial}
        best={best}
        onChange={onChange}
        onClear={onClear}
        onExit={goToMap}
        onNext={nextOf(level)}
        onShare={onShare}
      />
      {shareDialog}
    </>
  )
}

interface SharedProps {
  level: LevelDef
  circuit: Circuit
  /** 내 회로로 가져온 뒤 */
  onTaken(): void
}

/** 공유받은 회로로 하는 레벨. 내 기록에는 아무것도 남기지 않는다 */
export function SharedLevel({ level, circuit, onTaken }: SharedProps) {
  const best = useSave().data.levels.get(level.id)?.best ?? null
  const current = useRef(circuit)
  const [onShare, shareDialog] = useShare(levelPath(level.id))
  const onChange = useCallback((c: Circuit) => { current.current = c }, [])

  const take = () => {
    store.saveCircuit(level.id, current.current)
    store.flush()
    onTaken()
  }
  return (
    <SharedFrame
      replacesMine={() => hasWork(openCircuit(level.id, store.record(level.id).circuit))}
      onTake={take}
    >
      <PlayScreen
        level={level}
        initial={circuit}
        best={best}
        onChange={onChange}
        onClear={() => {}}
        onExit={goToMap}
        onNext={nextOf(level)}
        onShare={onShare}
      />
      {shareDialog}
    </SharedFrame>
  )
}
