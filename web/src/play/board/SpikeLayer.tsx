import { memo, useLayoutEffect, useRef } from 'react'
import type { Circuit } from '../../core/types.ts'
import { pointOn } from '../logic/geometry.ts'
import { type Playhead, STILL } from '../logic/playhead.ts'
import { type Recording, activeWires } from '../logic/recording.ts'
import type { WireShape } from '../logic/wires.ts'
import s from './board.module.css'

interface Props {
  circuit: Circuit
  shapes: readonly WireShape[]
  rec: Recording
  playhead: Playhead
  /** 점의 반지름 (판 좌표) */
  size: number
  /** 움직임 줄이기: 이동 없이 틱마다 자리만 바꾼다 */
  calm: boolean
}

/** 시냅스 위의 스파이크. 프레임마다 이 층의 점만 직접 옮기고 React 는 거치지 않는다. */
export const SpikeLayer = memo(function SpikeLayer({ circuit, shapes, rec, playhead, size, calm }: Props) {
  const layer = useRef<SVGGElement>(null)

  useLayoutEffect(() => {
    const g = layer.current!
    const pool: SVGCircleElement[] = []
    let shownTick = NaN
    let active: number[] = []

    const paint = () => {
      if (shownTick !== playhead.tick) {
        shownTick = playhead.tick
        active = activeWires(rec, circuit, shownTick)
        while (pool.length < active.length) {
          const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
          dot.setAttribute('r', String(size))
          pool.push(dot)
          g.append(dot)
        }
        pool.forEach((dot, i) => {
          dot.style.display = i < active.length ? '' : 'none'
          // 막는 신호는 속이 빈 점이다
          if (i < active.length) dot.setAttribute('class', circuit.wires[active[i]].w === 1 ? s.spike : s.spikeStop)
        })
      }
      const phase = calm ? STILL : playhead.phase
      active.forEach((wire, i) => {
        const p = pointOn(shapes[wire].curve, phase)
        pool[i].setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)
      })
    }
    paint()
    const off = playhead.onPaint(paint)
    return () => {
      off()
      g.replaceChildren()
    }
  }, [circuit, shapes, rec, playhead, size, calm])

  return <g ref={layer} data-testid="spikes" />
})
