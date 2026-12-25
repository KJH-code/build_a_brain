import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Circuit } from '../../core/types.ts'
import type { EditorConfig } from '../logic/editor.ts'
import { changeOf, changeSound, notesAt } from '../logic/feel.ts'
import type { Playhead } from '../logic/playhead.ts'
import type { Recording } from '../logic/recording.ts'
import { armSound, playSound } from '../sound.ts'

/** 회로를 고칠 때와 틱이 넘어갈 때의 소리. 움직임 줄이기와 상관없이 난다 */
export function useBoardSounds(
  lively: boolean, circuit: Circuit, { cols, rows }: EditorConfig, rec: Recording, playhead: Playhead,
): void {
  useEffect(() => (lively ? armSound() : undefined), [lively])

  // 처음 연 회로는 소리 없이 놓인다
  const seen = useRef(circuit)
  useLayoutEffect(() => {
    const before = seen.current
    seen.current = circuit
    const name = lively && before !== circuit ? changeSound(changeOf(before, circuit)) : null
    if (name) playSound(name)
  }, [lively, circuit])

  useLayoutEffect(() => {
    if (!lively) return
    let { tick } = playhead
    return playhead.subscribe(() => {
      if (playhead.tick === tick) return
      tick = playhead.tick
      notesAt(rec, circuit, cols, rows, playhead).forEach((step) => playSound('fire', step))
    })
  }, [lively, circuit, cols, rows, rec, playhead])
}
