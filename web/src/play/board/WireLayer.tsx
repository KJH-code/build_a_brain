import { type Ref, memo } from 'react'
import type { Circuit, Weight } from '../../core/types.ts'
import type { WireShape } from '../logic/wires.ts'
import { wireKey } from '../logic/wires.ts'
import s from './board.module.css'

export function WireEnd({ shape, weight }: { shape: Pick<WireShape, 'curve' | 'angle'>; weight: Weight }) {
  const { p3 } = shape.curve
  return (
    <path
      className={weight === 1 ? s.arrow : s.bar}
      transform={`translate(${p3.x} ${p3.y}) rotate(${shape.angle})`}
      d={weight === 1 ? 'M10 0L-1-6V6Z' : 'M0-8V8'}
    />
  )
}

export const WireLayer = memo(function WireLayer({ circuit, shapes, layer }: {
  circuit: Circuit; shapes: readonly WireShape[]; layer: Ref<SVGGElement>
}) {
  return (
    <g ref={layer}>
      {circuit.wires.map((w, i) => (
        <g
          key={wireKey(w)}
          className={w.w === 1 ? s.excite : s.inhibit}
          data-wire-index={i}
          data-weight={w.w}
          data-from={`${w.src}.${w.srcPort}`}
          data-to={`${w.dst}.${w.dstPort}`}
        >
          <path className={s.wire} d={shapes[i].path} />
          <WireEnd shape={shapes[i]} weight={w.w} />
        </g>
      ))}
    </g>
  )
})
