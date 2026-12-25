import { type RefObject, memo, useLayoutEffect, useRef } from 'react'
import type { Circuit } from '../../core/types.ts'
import type { Playhead } from '../logic/playhead.ts'
import type { Recording } from '../logic/recording.ts'
import type { WireShape } from '../logic/wires.ts'
import { Motion } from './motion.ts'

type Layer = RefObject<SVGGElement | null>

interface Props {
  circuit: Circuit
  shapes: readonly WireShape[]
  rec: Recording
  playhead: Playhead
  /** 점의 반지름 (판 좌표) */
  size: number
  wireLayer: Layer
  nodeLayer: Layer
  liveLayer: Layer
}

/** 손맛을 넣은 판의 스파이크. SpikeLayer 대신 놓이고, 선과 부품의 움직임까지 맡는다. */
export const LivelySpikes = memo(function LivelySpikes({
  circuit, shapes, rec, playhead, size, wireLayer, nodeLayer, liveLayer,
}: Props) {
  const leaving = useRef<SVGGElement>(null)
  const rings = useRef<SVGGElement>(null)
  const spikes = useRef<SVGGElement>(null)
  const motion = useRef<Motion>(null)

  useLayoutEffect(() => {
    const m = new Motion({
      wires: wireLayer.current!, nodes: nodeLayer.current!, live: liveLayer.current!,
      leaving: leaving.current!, rings: rings.current!, spikes: spikes.current!,
    }, playhead)
    motion.current = m
    const off = playhead.onPaint(m.paint)
    return () => {
      off()
      m.dispose()
    }
  }, [playhead, wireLayer, nodeLayer, liveLayer])

  useLayoutEffect(() => motion.current!.show({ circuit, shapes, rec, size }), [circuit, shapes, rec, size])

  return (
    <>
      <g ref={leaving} data-testid="leaving" />
      <g ref={rings} />
      <g ref={spikes} data-testid="spikes" />
    </>
  )
})
