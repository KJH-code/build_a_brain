import { memo, useSyncExternalStore } from 'react'
import type { CircuitNode } from '../../core/types.ts'
import { AXON, RING_BEADS, axonSegments, center } from '../logic/geometry.ts'
import type { Playhead } from '../logic/playhead.ts'
import { type Recording, liveLook } from '../logic/recording.ts'
import s from './board.module.css'

interface Props { node: CircuitNode; flipped: boolean; rec: Recording; playhead: Playhead }

/** 재생에 따라 바뀌는 부분만 그린다. 모습이 달라진 노드만 다시 그려진다. */
export const LiveNode = memo(function LiveNode({ node, flipped, rec, playhead }: Props) {
  const look = useSyncExternalStore(playhead.subscribe, () => liveLook(rec, node, playhead.tick))
  const [bits, text] = look.split('|')
  const lit = bits.includes('1')
  const c = center(node)
  return (
    <g transform={`translate(${c.x} ${c.y})`} data-live-id={node.id} data-fired={lit}>
      {/* 손맛을 넣은 판에서는 Motion 이 이 묶음을 몸통과 함께 움직인다. 글자는 가만히 있다 */}
      <g>
        {(node.kind === 'neuron' || node.kind === 'tonic') && lit && (
          <>
            <circle className={s.fired} r={11} />
            {node.seed > 0 && <text className={s.seedLit} y={4}>{node.seed}</text>}
          </>
        )}
        {node.kind === 'input' && (
          <>
            {lit && <circle className={s.fired} cx={3} r={11} />}
            {text && <circle className={s.waiting} cx={3} r={12} />}
          </>
        )}
        {node.kind === 'output' && lit && <path className={s.fired} d="M0-15C14-6 14 6 0 15C-14 6-14-6 0-15Z" />}
        {node.kind === 'delay' && lit && axonSegments(node, flipped).map(({ x, w }, i) => (
          bits[i] === '1' && <rect key={x} className={s.fired} x={x} y={-AXON.thick} width={w} height={AXON.thick * 2} />
        ))}
        {node.kind === 'memory' && RING_BEADS.map(([x, y], i) => (
          bits[i] === '1' && <circle key={`${x},${y}`} className={s.fired} cx={x} cy={y} r={6} />
        ))}
      </g>
      {(node.kind === 'neuron' || node.kind === 'tonic') && text && <text className={s.potential} x={24} y={30}>{text}</text>}
      {node.kind === 'output' && <text className={lit ? s.countLit : s.count} y={5} data-count={text}>{text}</text>}
      {node.kind === 'delay' && text && <text className={s.potential} x={24} y={-16}>{text}</text>}
      {node.kind === 'memory' && <text className={s.value} y={9} data-value={text}>{text}</text>}
    </g>
  )
})
