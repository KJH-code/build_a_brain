import { type CSSProperties, type ReactNode, type RefObject, memo, useMemo, useRef } from 'react'
import type { Circuit, CircuitNode } from '../../core/types.ts'
import type { EditorAction, EditorState } from '../logic/editor.ts'
import { CELL, center, flippedDelays } from '../logic/geometry.ts'
import type { Cue } from '../logic/guide.ts'
import { type Titles, nodeName } from '../logic/names.ts'
import type { Playhead } from '../logic/playhead.ts'
import type { Recording } from '../logic/recording.ts'
import type { Store } from '../logic/store.ts'
import { toScreen } from '../logic/view.ts'
import { routeWires } from '../logic/wires.ts'
import { Icon } from '../panels/Icon.tsx'
import { useCalm } from '../useCalm.ts'
import { LiveNode } from './LiveNode.tsx'
import { NodeShape } from './NodeShape.tsx'
import { LivelySpikes } from './LivelySpikes.tsx'
import { Overlay } from './Overlay.tsx'
import { SpikeLayer } from './SpikeLayer.tsx'
import { WireLayer } from './WireLayer.tsx'
import { useBoardSounds } from './useBoardSounds.ts'
import { type Spot, useHand } from './useHand.ts'
import s from './board.module.css'

interface Props {
  store: Store<EditorState, EditorAction>
  editor: EditorState
  rec: Recording
  playhead: Playhead
  /** 재생 중에 입력을 누르면 쏘는가 */
  shoots: boolean
  onFire(id: number): void
  spotRef: RefObject<Spot>
  cue: Cue | null
  /** 소리와 손맛을 넣는가 */
  lively: boolean
  /** 판 위쪽 줄에 보일 말 */
  message: ReactNode
  /** 실패한 이유. 넓은 화면에서는 message 자리에, 좁은 화면에서는 판 아래에 보인다 */
  verdict: ReactNode
  /** 알림이 떠 있어 넓은 화면에서도 message 를 먼저 보여야 하는가 */
  hushed: boolean
  /** 선택한 노드의 조작줄 */
  bar: ReactNode
}

const Plate = memo(function Plate({ cols, rows }: { cols: number; rows: number }) {
  return (
    <>
      <defs>
        <pattern id="grid" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
          <circle className={s.dot} cx={CELL / 2} cy={CELL / 2} r={1.8} />
        </pattern>
      </defs>
      <rect className={s.plate} width={cols * CELL} height={rows * CELL} data-testid="plate" data-cols={cols} data-rows={rows} />
      <rect fill="url(#grid)" width={cols * CELL} height={rows * CELL} />
    </>
  )
})

function tintsOf(circuit: Circuit): Map<number, number> {
  return new Map(circuit.nodes.filter((n) => n.kind === 'input').map((n, i) => [n.id, (i % 3) + 1]))
}

const titleOf = (n: CircuitNode, titles: Titles) => (
  n.kind === 'input' || n.kind === 'output' || n.kind === 'tonic' ? nodeName(n, titles) : ''
)

export function Board({ store, editor, rec, playhead, shoots, onFire, spotRef, cue, lively, message, verdict, hushed, bar }: Props) {
  const { circuit, config, selection, tool } = editor
  const { cols, rows, titles } = config
  const calm = useCalm()
  const shapes = useMemo(() => routeWires(circuit), [circuit])
  const flipped = useMemo(() => flippedDelays(circuit), [circuit])
  const tints = useMemo(() => tintsOf(circuit), [circuit])
  const { svg, size, view, gesture, hover, handlers, zoom, fit } = useHand({
    store, editor, spotRef, onFire, isLive: () => shoots && playhead.playing,
  })
  const { scale } = view
  useBoardSounds(lively, circuit, config, rec, playhead)
  const wireLayer = useRef<SVGGElement>(null)
  const nodeLayer = useRef<SVGGElement>(null)
  const liveLayer = useRef<SVGGElement>(null)
  const spikes = { circuit, shapes, rec, playhead, size: Math.max(5, Math.round(3.5 / scale)) }

  // 조작줄이 고른 노드를 가리지 않게 반대쪽에 띄운다
  const lead = circuit.nodes.find((n) => selection.includes(n.id))
  const low = lead !== undefined && toScreen(view, center(lead)).y > size.h * 0.55

  return (
    <section className={s.board} data-first={verdict && !hushed ? 'verdict' : 'message'} aria-label="회로판">
      <div className={s.head}>
        <div className={s.message} role="status">{message}</div>
        <div className={s.zoom}>
          <button aria-label="축소" title="축소" onClick={() => zoom(1 / 1.35)}><Icon name="minus" /></button>
          <button aria-label="확대" title="확대" onClick={() => zoom(1.35)}><Icon name="plus" /></button>
          <button aria-label="판 전체 보기" title="판 전체 보기" onClick={fit}><Icon name="fit" /></button>
        </div>
      </div>
      <div className={s.stage}>
        <svg
          ref={svg}
          className={s.svg}
          data-testid="board"
          data-mode={tool === 'erase' ? 'erase' : tool === 'select' ? 'select' : 'part'}
          data-over={hover?.kind}
          role="group"
          aria-label="회로"
          {...handlers}
        >
          <g
            transform={`translate(${view.x} ${view.y}) scale(${scale})`}
            // 작게 줄여도 선과 이름은 읽을 수 있는 크기를 지킨다
            style={{
              '--line': `${Math.max(2, 1.5 / scale).toFixed(2)}px`,
              '--name': `${Math.min(30, Math.max(13, 11.5 / scale)).toFixed(1)}px`,
            } as CSSProperties}
          >
            <Plate cols={cols} rows={rows} />
            <WireLayer circuit={circuit} shapes={shapes} layer={wireLayer} />
            <g ref={nodeLayer}>
              {circuit.nodes.map((n) => (
                <NodeShape
                  key={n.id} node={n} title={titleOf(n, titles)} tint={tints.get(n.id) ?? 0}
                  flipped={flipped.has(n.id)} cols={cols}
                />
              ))}
            </g>
            <g className={s.quiet} ref={liveLayer}>
              {circuit.nodes.map((n) => (
                <LiveNode key={n.id} node={n} flipped={flipped.has(n.id)} rec={rec} playhead={playhead} />
              ))}
            </g>
            <g className={s.quiet}>
              {lively && !calm
                ? <LivelySpikes {...spikes} wireLayer={wireLayer} nodeLayer={nodeLayer} liveLayer={liveLayer} />
                : <SpikeLayer {...spikes} calm={calm} />}
            </g>
            <Overlay editor={editor} shapes={shapes} gesture={gesture} hover={hover} cue={cue} />
          </g>
        </svg>
        {bar && gesture.kind !== 'move' && <div className={low ? s.barTop : s.barBottom}>{bar}</div>}
      </div>
      <div className={s.verdict} role="status">{verdict}</div>
    </section>
  )
}
