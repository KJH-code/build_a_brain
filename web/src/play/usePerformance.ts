import { useEffect, useEffectEvent, useState } from 'react'
import type { Circuit } from '../core/types.ts'
import { type Playhead, STILL } from './logic/playhead.ts'
import { type Cue, plan } from './logic/tempo.ts'
import type { Workbench } from './useWorkbench.ts'

export interface Show {
  circuit: Circuit
  /** 차례로 보여줄 케이스. 실패한 케이스가 있으면 그것이 마지막이다 */
  cues: Cue[]
  /** 끝난 뒤에 그림으로 남겨 둘 케이스 */
  bow: number
}

interface Options {
  playhead: Playhead
  /** 회로를 고치면 공연을 그만둔다 */
  store: Workbench['store']
  onCase(index: number): void
  /** 건너뛰지 않고 끝까지 보았다 */
  onFinish(): void
}

/** 케이스를 차례로 재생한다. 시계를 따로 두지 않고 재생 커서만 보고 넘어간다. */
export function usePerformance({ playhead, store, onCase, onFinish }: Options) {
  const [show, setShow] = useState<Show | null>(null)
  const toCase = useEffectEvent(onCase)
  const finish = useEffectEvent(onFinish)

  useEffect(() => {
    if (!show) return
    let index = 0
    // 고른 속도가 더 빠르면 그 속도로 본다
    const tempos = plan(show.cues).map((tempo) => (tick: number) => Math.max(playhead.speed, tempo(tick)))
    const look = () => {
      const { tick, phase, pace } = playhead
      // 사람이 재생 버튼이나 타임라인을 만졌다
      if (pace === 0) return setShow(null)
      const stop = show.cues[index].stop
      if (tick < stop || (tick === stop && phase < STILL)) return
      if (index < show.cues.length - 1) {
        index += 1
        toCase(index)
        playhead.perform(playhead.chosen ?? tempos[index])
      } else {
        toCase(show.bow)
        playhead.seek(show.cues[show.bow].stop)
        finish()
      }
    }
    // 멈출 틱의 그림과 소리가 다 나온 뒤에 넘어간다
    const offPaint = playhead.onPainted(look)
    const offStore = store.subscribe(() => { if (store.get().circuit !== show.circuit) playhead.pause() })
    toCase(0)
    playhead.perform(tempos[0])
    return () => {
      offPaint()
      offStore()
    }
  }, [show, store, playhead])

  /** 바로 마지막 장면으로 간다 */
  const skip = () => {
    if (!show) return
    onCase(show.bow)
    playhead.seek(show.cues[show.bow].stop)
  }

  return { showing: show !== null, start: setShow, skip }
}
