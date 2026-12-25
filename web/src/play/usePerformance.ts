import { useEffect, useEffectEvent, useState } from 'react'
import type { Circuit } from '../core/types.ts'
import { type Playhead, STILL } from './logic/playhead.ts'
import type { Workbench } from './useWorkbench.ts'

/** 공연을 시작하는 가장 느린 빠르기(배속). 1초에 6틱이다 */
const PACE = 2

export interface Show {
  circuit: Circuit
  /** 차례로 보여줄 케이스마다 멈출 틱. 실패한 케이스가 있으면 그것이 마지막이다 */
  stops: number[]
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
    const look = () => {
      const { tick, phase, pace } = playhead
      // 사람이 재생 버튼이나 타임라인을 만졌다
      if (pace === 0) return setShow(null)
      const stop = show.stops[index]
      if (tick < stop || (tick === stop && phase < STILL)) return
      if (index < show.stops.length - 1) {
        index += 1
        toCase(index)
        playhead.perform(pace)
      } else {
        playhead.seek(stop)
        finish()
      }
    }
    // 멈출 틱의 그림과 소리가 다 나온 뒤에 넘어간다
    const offPaint = playhead.onPainted(look)
    const offStore = store.subscribe(() => { if (store.get().circuit !== show.circuit) playhead.pause() })
    toCase(0)
    playhead.perform(Math.max(playhead.speed, PACE))
    return () => {
      offPaint()
      offStore()
    }
  }, [show, store, playhead])

  /** 바로 마지막 장면으로 간다 */
  const skip = () => {
    if (!show) return
    onCase(show.stops.length - 1)
    playhead.seek(show.stops.at(-1)!)
  }

  return { showing: show !== null, start: setShow, skip }
}
