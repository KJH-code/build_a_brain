import { outPorts, inPorts, canPlace } from '../../core/circuit.ts'
import type { CircuitNode } from '../../core/types.ts'
import { type EditorState, isPart, kindOf } from '../logic/editor.ts'
import { whyNotConnect } from '../logic/explain.ts'
import { AXON, MEMORY_HALF, R, cellCenter, center, curvePath, sub } from '../logic/geometry.ts'
import type { Gesture } from '../logic/gesture.ts'
import type { Cue } from '../logic/guide.ts'
import type { Target } from '../logic/pick.ts'
import { type WireShape, previewCurve } from '../logic/wires.ts'
import { GhostShape } from './NodeShape.tsx'
import { WireEnd } from './WireLayer.tsx'
import s from './board.module.css'

function Halo({ node, className }: { node: CircuitNode; className: string }) {
  const c = center(node)
  if (node.kind === 'memory') {
    const h = MEMORY_HALF + 6
    return <rect className={className} x={c.x - h} y={c.y - h} width={h * 2} height={h * 2} rx={20} />
  }
  if (node.kind === 'delay') {
    const w = AXON.half + 7
    return <rect className={className} x={c.x - w} y={c.y - 18} width={w * 2} height={36} rx={18} />
  }
  return <circle className={className} cx={c.x} cy={c.y} r={R + (node.kind === 'output' ? 11 : 9)} />
}

function WirePreview({ editor, g }: { editor: EditorState; g: Gesture & { kind: 'wire' } }) {
  const { circuit, config } = editor
  const good = g.drop && !g.drop.why ? g.drop : null
  const curve = previewCurve(circuit, g.src, g.srcPort, g.at, good)
  const open = circuit.nodes.filter((n) => n.id !== g.src && inPorts(n.kind).some((port) => (
    whyNotConnect(circuit, g.src, g.srcPort, n.id, port, config.titles) === null
  )))
  const target = circuit.nodes.find((n) => n.id === g.drop?.id)
  if (!curve) return null
  const d = sub(curve.p3, curve.p2)
  return (
    <>
      {open.map((n) => <Halo key={n.id} node={n} className={s.open} />)}
      {target && <Halo node={target} className={good ? s.target : s.refused} />}
      <g className={s.excite}>
        <path className={good ? s.wire : s.loose} d={curvePath(curve)} />
        <WireEnd shape={{ curve, angle: (Math.atan2(d.y, d.x) * 180) / Math.PI }} weight={1} />
      </g>
    </>
  )
}

function MovePreview({ editor, g }: { editor: EditorState; g: Gesture & { kind: 'move' } }) {
  const { circuit, config } = editor
  const moving = circuit.nodes.filter((n) => !n.locked && g.ids.includes(n.id))
  const ignore = new Set(moving.map((n) => n.id))
  if (g.dx === 0 && g.dy === 0) return null
  return moving.map((n) => {
    const at = { ...n, gx: n.gx + g.dx, gy: n.gy + g.dy }
    return <GhostShape key={n.id} node={at} bad={!canPlace(circuit, n.kind, at.gx, at.gy, config.cols, config.rows, ignore)} />
  })
}

function CueMark({ cue, editor }: { cue: Cue; editor: EditorState }) {
  if (cue.kind === 'verify') return null
  if (cue.kind === 'cell') {
    const c = cellCenter(cue.gx, cue.gy)
    return <circle className={s.cue} cx={c.x} cy={c.y} r={R} />
  }
  const to = editor.circuit.nodes.find((n) => n.id === cue.to)
  const curve = to && previewCurve(editor.circuit, cue.from, 'out', center(to), { id: to.id, port: 'in' })
  if (!curve) return null
  const d = sub(curve.p3, curve.p2)
  return (
    <g className={s.cueLink}>
      <path className={s.cue} d={curvePath(curve)} />
      <WireEnd shape={{ curve, angle: (Math.atan2(d.y, d.x) * 180) / Math.PI }} weight={1} />
    </g>
  )
}

interface Props {
  editor: EditorState
  shapes: readonly WireShape[]
  gesture: Gesture
  hover: Target | null
  cue: Cue | null
}

/** 조작하는 동안에만 보이는 표시: 선택, 미리 보기, 이을 수 있는 대상, 첫 안내 */
export function Overlay({ editor, shapes, gesture, hover, cue }: Props) {
  const { circuit, selection, tool, config, moving } = editor
  const selected = circuit.nodes.filter((n) => selection.includes(n.id))
  const idle = gesture.kind === 'idle'
  const over = idle && hover?.kind === 'node' ? circuit.nodes.find((n) => n.id === hover.id) : undefined
  const lead = moving && selected.find((n) => !n.locked)
  return (
    <g>
      {idle && cue && <CueMark cue={cue} editor={editor} />}
      {selected.map((n) => <Halo key={n.id} node={n} className={s.selected} />)}
      {over && (outPorts(over.kind).length > 0 || tool !== 'erase') && <Halo node={over} className={s.over} />}
      {idle && hover?.kind === 'wire' && shapes[hover.index] && (
        <path className={s.overWire} d={shapes[hover.index].path} />
      )}
      {idle && hover?.kind === 'cell' && !lead && isPart(tool)
        && canPlace(circuit, kindOf(tool), hover.gx, hover.gy, config.cols, config.rows) && (
        <GhostShape
          bad={false}
          node={{ id: circuit.nextId, kind: kindOf(tool), gx: hover.gx, gy: hover.gy, seed: tool === 'seed' ? 1 : 0, length: 4 }}
        />
      )}
      {gesture.kind === 'wire' && <WirePreview editor={editor} g={gesture} />}
      {gesture.kind === 'move' && <MovePreview editor={editor} g={gesture} />}
      {gesture.kind === 'marquee' && (
        <rect
          className={s.marquee}
          x={Math.min(gesture.from.x, gesture.to.x)}
          y={Math.min(gesture.from.y, gesture.to.y)}
          width={Math.abs(gesture.from.x - gesture.to.x)}
          height={Math.abs(gesture.from.y - gesture.to.y)}
        />
      )}
    </g>
  )
}
