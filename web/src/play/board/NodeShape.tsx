import { memo } from 'react'
import type { CircuitNode } from '../../core/types.ts'
import { AXON, CELL, MEMORY_HALF, MEMORY_PORTS, MEMORY_RING, R, RING_BEADS, axonSegments, center, dendrites } from '../logic/geometry.ts'
import s from './board.module.css'

const PORT_NAME = { in: '넣기', take: '빼기', some: '뺐다', none: '비었다' } as const

const MUSCLE = 'M0-27C22-11 22 11 0 27C-22 11-22-11 0-27Z'
const RECEPTOR = 'M-9-20H0A20 20 0 0 1 0 20H-9A24 24 0 0 0-9-20Z'

function Body({ node, flipped }: { node: Pick<CircuitNode, 'kind' | 'id' | 'length'>; flipped: boolean }) {
  switch (node.kind) {
    case 'neuron':
      return (
        <>
          <path className={s.thin} d={dendrites(node.id)} />
          <circle className={s.body} r={R} />
          <circle className={s.nucleus} r={8} />
        </>
      )
    case 'tonic':
      return (
        <>
          <circle className={s.body} r={R} />
          <circle className={s.thin} r={R - 5} />
          <circle className={s.nucleus} r={8} />
        </>
      )
    case 'input':
      return (
        <>
          <path className={s.thin} d="M-14-13L-24-19M-15-4L-27-6M-15 4L-27 6M-14 13L-24 19" />
          <path className={s.body} d={RECEPTOR} />
          <circle className={s.nucleus} cx={3} r={8} />
        </>
      )
    case 'output':
      return (
        <>
          <path className={s.body} d={MUSCLE} />
          <path className={s.thin} d="M0-34V-27M0 27V34M-5-20V-13M0-23V-13M5-20V-13M-5 13V20M0 13V23M5 13V20" />
        </>
      )
    case 'delay':
      return (
        <>
          <path className={s.line} d={`M${-AXON.half} 0H${AXON.half}`} />
          {axonSegments(node as CircuitNode, flipped).map(({ x, w }) => (
            <rect key={x} className={s.myelin} x={x} y={-AXON.thick} width={w} height={AXON.thick * 2} rx={Math.min(3, w / 3)} />
          ))}
          <text className={s.length} y={AXON.thick + 5}>{node.length}틱</text>
        </>
      )
    case 'memory':
      return (
        <>
          <rect className={s.body} x={-MEMORY_HALF} y={-MEMORY_HALF} width={MEMORY_HALF * 2} height={MEMORY_HALF * 2} rx={16} />
          <circle className={s.ring} r={MEMORY_RING} />
          {RING_BEADS.map(([x, y]) => <circle key={`${x},${y}`} className={s.bead} cx={x} cy={y} r={5} />)}
          {(['in', 'take', 'some', 'none'] as const).map((port) => {
            const { x, y } = MEMORY_PORTS[port]
            return (
              <g key={port} data-port={port}>
                <circle className={x < 0 ? s.portIn : s.portOut} cx={x} cy={y} r={6} />
                <text className={s.port} x={x + (x < 0 ? 10 : -10)} y={y + (y < 0 ? -2 : 11)} style={{ textAnchor: x < 0 ? 'start' : 'end' }}>
                  {PORT_NAME[port]}
                </text>
              </g>
            )
          })}
        </>
      )
  }
}

export interface NodeShapeProps {
  node: CircuitNode
  /** 장치 아래에 쓰는 이름. 장치가 아니면 '' */
  title: string
  /** 입력 구분색 번호. 입력이 아니면 0 */
  tint: number
  flipped: boolean
  cols: number
}

export const NodeShape = memo(function NodeShape({ node, title, tint, flipped, cols }: NodeShapeProps) {
  const c = center(node)
  // 판 가장자리의 이름이 화면 밖으로 잘리지 않게 안쪽으로 붙인다
  const edge = node.gx === 0 ? 'start' : node.gx === cols - 1 ? 'end' : 'middle'
  const shift = edge === 'start' ? 6 - CELL / 2 : edge === 'end' ? CELL / 2 - 6 : 0
  const long = title.length > 3
  return (
    <g
      transform={`translate(${c.x} ${c.y})`}
      className={tint > 0 ? s[`tint${tint}`] : undefined}
      data-node-id={node.id}
      data-label={node.label}
      data-kind={node.kind}
      data-cell={`${node.gx},${node.gy}`}
    >
      {/* 손맛을 넣은 판에서는 Motion 이 이 묶음을 움직인다. 이름은 가만히 있다 */}
      <g>
        <Body node={node} flipped={flipped} />
      </g>
      {/* 크기가 바뀌는 글자는 프레임마다 다시 짜여 느리다. 숫자는 묶음 밖에 둔다 */}
      {node.kind === 'neuron' && node.seed > 0 && <text className={s.seed} y={4}>{node.seed}</text>}
      {title && (
        <text className={s.title} x={long ? shift : 0} y={node.kind === 'output' ? R + 15 : R + 8} style={{ textAnchor: long ? edge : 'middle' }}>{title}</text>
      )}
    </g>
  )
})

/** 놓기 전에 보이는 반투명 모양 */
export function GhostShape({ node, bad }: { node: Pick<CircuitNode, 'kind' | 'gx' | 'gy' | 'id' | 'length' | 'seed'>; bad: boolean }) {
  const c = center(node)
  return (
    <g transform={`translate(${c.x} ${c.y})`} className={bad ? s.ghostBad : s.ghost}>
      <Body node={node} flipped={false} />
      {node.kind === 'neuron' && node.seed > 0 && <text className={s.seed} y={4}>{node.seed}</text>}
      {bad && <path className={s.cross} d="M-9-9L9 9M9-9L-9 9" />}
    </g>
  )
}
