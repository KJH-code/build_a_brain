import { inPorts, outPorts } from '../../core/circuit.ts'
import type { Circuit, CircuitNode, InPort, OutPort } from '../../core/types.ts'
import { type EditorAction, type EditorState, isPart } from './editor.ts'
import { whyNotConnect } from './explain.ts'
import { type Pt, add, bodyDistance, cellOf, center, dist, nearestPort, sub } from './geometry.ts'
import { nodeName } from './names.ts'
import { REACH, type Target, nearestNode, nearestWire, pick } from './pick.ts'
import { type Size, type View, clampView, toWorld, zoomAt } from './view.ts'
import { type WireShape, wireKey } from './wires.ts'

/** 손가락이나 마우스 하나. at 은 판 화면의 왼쪽 위에서 잰 픽셀이다. */
export interface Pointer {
  id: number
  at: Pt
  touch: boolean
  /** 0 왼쪽, 1 가운데, 2 오른쪽 */
  button: number
  /** 선택에 더하기 (Shift, Ctrl, Cmd) */
  extend: boolean
}

export interface Drop { id: number; port: InPort; why: string | null }

export type Gesture =
  | { kind: 'idle' }
  /** 이미 끝난 동작. 손을 모두 뗄 때까지 아무 일도 하지 않는다 */
  | { kind: 'spent' }
  /**
   * wire 는 누른 선의 이름이다. 누르는 동안 회로가 바뀌면 순번은 다른 선을 가리킨다.
   * moving 은 누를 때 옮길 자리를 기다리고 있었는가다.
   */
  | { kind: 'press'; from: Pt; start: Pt; target: Target; node: number | null; wire: string | null; moving: boolean }
  | { kind: 'wire'; src: number; srcPort: OutPort; at: Pt; left: boolean; drop: Drop | null }
  | { kind: 'move'; ids: readonly number[]; held: readonly CircuitNode[]; start: Pt; dx: number; dy: number }
  | { kind: 'marquee'; from: Pt; to: Pt; extend: boolean }
  | { kind: 'erase'; from: Pt; at: Pt; stroke: number; rubbing: boolean }
  | { kind: 'pan' }
  | { kind: 'pinch' }

export interface Hand {
  gesture: Gesture
  points: readonly { id: number; at: Pt }[]
  strokes: number
}

export interface GestureContext {
  editor: EditorState
  shapes: readonly WireShape[]
  view: View
  size: Size
  /** 자유 편집기가 재생 중이면 입력을 누를 때 고르지 않고 쏜다 */
  live: boolean
}

export type Effect =
  | { type: 'edit'; action: EditorAction }
  | { type: 'view'; view: View }
  | { type: 'fire'; id: number }

export interface Outcome { hand: Hand; effects: Effect[] }

export const REST: Hand = { gesture: { kind: 'idle' }, points: [], strokes: 0 }
/** 이만큼 움직이면 누른 것이 아니라 끈 것이다 (화면 픽셀) */
const SLOP = { touch: 9, mouse: 4 }

const edit = (action: EditorAction): Effect => ({ type: 'edit', action })
const mode = (p: Pointer) => (p.touch ? 'touch' : 'mouse')
const nodeById = (c: Circuit, id: number) => c.nodes.find((n) => n.id === id)

export function placingAt(ctx: GestureContext) {
  const { tool, config } = ctx.editor
  return isPart(tool) ? { cols: config.cols, rows: config.rows } : null
}

/** 놓을 자리로 잡힌 노드와 단자. 자기 고리는 나갔다가 몸통 위로 돌아와야 잡힌다. */
export function dropAt(ctx: GestureContext, src: number, srcPort: OutPort, p: Pt, left: boolean, touch: boolean): Drop | null {
  const { circuit, config } = ctx.editor
  const hit = nearestNode(circuit, p, (touch ? REACH.touch : 14) / ctx.view.scale)
  if (!hit || (hit.node.id === src && (!left || hit.d > 12))) return null
  const ports = inPorts(hit.node.kind)
  const port = ports.length > 0 ? nearestPort(hit.node, ports, p) : 'in'
  return { id: hit.node.id, port, why: whyNotConnect(circuit, src, srcPort, hit.node.id, port, config.titles) }
}

/** 지우개가 a 에서 b 로 지나며 닿은 것 */
function rub(ctx: GestureContext, a: Pt, b: Pt, reach: number, stroke: number): Effect[] {
  const { circuit } = ctx.editor
  const nodes = new Set<number>()
  const wires = new Set<string>()
  const steps = Math.max(1, Math.ceil(dist(a, b) / 8))
  for (let i = 0; i <= steps; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }
    const node = nearestNode(circuit, p, 0)
    if (node) {
      if (!node.node.locked) nodes.add(node.node.id)
      continue
    }
    const wire = nearestWire(ctx.shapes, p, reach)
    if (wire) wires.add(wireKey(circuit.wires[wire.index]))
  }
  if (nodes.size === 0 && wires.size === 0) return []
  return [edit({ type: 'erase', nodes: [...nodes], wires: [...wires], stroke })]
}

function eraseTap(ctx: GestureContext, p: Pt, touch: boolean, stroke: number): Effect[] {
  const target = pick(ctx.editor.circuit, ctx.shapes, p, { scale: ctx.view.scale, touch, placing: null })
  if (target.kind === 'node') return [edit({ type: 'erase', nodes: [target.id], wires: [], stroke })]
  if (target.kind !== 'wire') return []
  return [edit({ type: 'erase', nodes: [], wires: [wireKey(ctx.editor.circuit.wires[target.index])], stroke })]
}

export function pointerDown(hand: Hand, ctx: GestureContext, p: Pointer): Outcome {
  const points = [...hand.points.filter((x) => x.id !== p.id), { id: p.id, at: p.at }]
  if (points.length > 1) {
    const gesture: Gesture = { kind: points.length === 2 && p.touch ? 'pinch' : 'spent' }
    return { hand: { ...hand, gesture, points }, effects: [] }
  }
  const start = toWorld(ctx.view, p.at)
  if (p.button === 1) return { hand: { ...hand, gesture: { kind: 'pan' }, points }, effects: [] }
  if (p.button === 2 || ctx.editor.tool === 'erase') {
    const stroke = hand.strokes + 1
    const gesture: Gesture = { kind: 'erase', from: p.at, at: start, stroke, rubbing: !p.touch }
    // 손가락은 두 번째 손가락이 닿을 수 있으니 움직이거나 뗄 때까지 지우지 않는다
    return { hand: { gesture, points, strokes: stroke }, effects: p.touch ? [] : eraseTap(ctx, start, false, stroke) }
  }
  const { circuit } = ctx.editor
  const target = pick(circuit, ctx.shapes, start, { scale: ctx.view.scale, touch: p.touch, placing: placingAt(ctx) })
  const near = nearestNode(circuit, start, REACH[mode(p)] / ctx.view.scale)
  return {
    hand: {
      ...hand,
      points,
      gesture: {
        kind: 'press', from: p.at, start, target, node: near?.node.id ?? null, moving: ctx.editor.moving,
        wire: target.kind === 'wire' ? wireKey(circuit.wires[target.index]) : null,
      },
    },
    effects: [],
  }
}

/** 누른 채 끌기 시작했을 때 무엇이 되는가 */
function beginDrag(ctx: GestureContext, g: Gesture & { kind: 'press' }, p: Pointer): { gesture: Gesture; effects: Effect[] } {
  const { circuit, tool, selection, moving, config } = ctx.editor
  const node = g.node === null ? undefined : nodeById(circuit, g.node)
  // 누르는 동안 사라진 노드에서는 아무것도 시작하지 않는다
  if (!node && g.node !== null) return { gesture: { kind: 'spent' }, effects: [] }
  if (!node) {
    if (tool === 'select' && !moving) {
      return { gesture: { kind: 'marquee', from: g.start, to: toWorld(ctx.view, p.at), extend: p.extend }, effects: [] }
    }
    return { gesture: { kind: 'pan' }, effects: [{ type: 'view', view: panned(ctx, sub(p.at, g.from)) }] }
  }
  const movable = selection.some((id) => nodeById(circuit, id)?.locked === false)
  if (selection.includes(node.id) && movable && (tool === 'select' || moving)) {
    const held = circuit.nodes.filter((n) => selection.includes(n.id))
    return { gesture: { kind: 'move', ids: selection, held, start: g.start, dx: 0, dy: 0 }, effects: [] }
  }
  const ports = outPorts(node.kind)
  if (ports.length === 0) {
    const text = `${nodeName(node, config.titles)}에서는 선이 나갈 수 없어요`
    return { gesture: { kind: 'spent' }, effects: [edit({ type: 'say', text })] }
  }
  const srcPort = nearestPort(node, ports, g.start)
  return { gesture: { kind: 'wire', src: node.id, srcPort, at: g.start, left: false, drop: null }, effects: [] }
}

function panned(ctx: GestureContext, by: Pt): View {
  const { cols, rows } = ctx.editor.config
  const at = add(ctx.view, by)
  return clampView({ scale: ctx.view.scale, ...at }, ctx.size, cols, rows)
}

function pinched(ctx: GestureContext, before: readonly { at: Pt }[], after: readonly { at: Pt }[]): View {
  const { cols, rows } = ctx.editor.config
  const mid = (ps: readonly { at: Pt }[]) => ({ x: (ps[0].at.x + ps[1].at.x) / 2, y: (ps[0].at.y + ps[1].at.y) / 2 })
  const spread = (ps: readonly { at: Pt }[]) => Math.max(1, dist(ps[0].at, ps[1].at))
  const view = zoomAt(ctx.view, mid(before), spread(after) / spread(before), ctx.size, cols, rows)
  return panned({ ...ctx, view }, sub(mid(after), mid(before)))
}

export function pointerMove(hand: Hand, ctx: GestureContext, p: Pointer): Outcome {
  const old = hand.points.find((x) => x.id === p.id)
  if (!old) return { hand, effects: [] }
  const points = hand.points.map((x) => (x.id === p.id ? { id: p.id, at: p.at } : x))
  const at = toWorld(ctx.view, p.at)
  const go = (gesture: Gesture, effects: Effect[] = []): Outcome => ({ hand: { ...hand, gesture, points }, effects })
  const g = hand.gesture

  switch (g.kind) {
    case 'press': {
      if (dist(g.from, p.at) < SLOP[mode(p)]) return go(g)
      const begun = beginDrag(ctx, g, p)
      if (begun.effects.length > 0) return go(begun.gesture, begun.effects)
      const next = pointerMove({ ...hand, gesture: begun.gesture }, ctx, p)
      return next
    }
    case 'wire': {
      const src = nodeById(ctx.editor.circuit, g.src)
      if (!src) return go({ kind: 'spent' })
      const left = g.left || bodyDistance(src, at) > 24
      return go({ ...g, at, left, drop: dropAt(ctx, g.src, g.srcPort, at, left, p.touch) })
    }
    case 'move': {
      const from = cellOf(g.start)
      const to = cellOf(at)
      return go({ ...g, dx: to.gx - from.gx, dy: to.gy - from.gy })
    }
    case 'marquee':
      return go({ ...g, to: at })
    case 'erase': {
      if (!g.rubbing && dist(g.from, p.at) < SLOP.touch) return go(g)
      const reach = (p.touch ? 10 : 5) / ctx.view.scale
      return go({ ...g, at, rubbing: true }, rub(ctx, g.at, at, reach, g.stroke))
    }
    case 'pan':
      return go(g, [{ type: 'view', view: panned(ctx, sub(p.at, old.at)) }])
    case 'pinch':
      return go(g, [{ type: 'view', view: pinched(ctx, hand.points, points) }])
    default:
      return go(g)
  }
}

function click(ctx: GestureContext, g: Gesture & { kind: 'press' }, p: Pointer): Effect[] {
  const { circuit, selection, moving, tool } = ctx.editor
  const { target } = g
  if (moving !== g.moving) return []
  if (moving) {
    const lead = circuit.nodes.find((n) => !n.locked && selection.includes(n.id))
    if (!lead || (target.kind === 'node' && selection.includes(target.id))) return [edit({ type: 'moving', on: false })]
    const cell = cellOf(g.start)
    return [edit({ type: 'move', ids: selection, dx: cell.gx - lead.gx, dy: cell.gy - lead.gy })]
  }
  switch (target.kind) {
    case 'node': {
      if (!nodeById(circuit, target.id)) return []
      if (ctx.live && nodeById(circuit, target.id)?.kind === 'input') return [{ type: 'fire', id: target.id }]
      if (!p.extend) return [edit({ type: 'select', ids: [target.id] })]
      const ids = selection.includes(target.id)
        ? selection.filter((id) => id !== target.id)
        : [...selection, target.id]
      return [edit({ type: 'select', ids })]
    }
    case 'wire':
      return g.wire === null ? [] : [edit({ type: 'toggle', wire: g.wire })]
    case 'cell':
      return [edit({ type: 'place', gx: target.gx, gy: target.gy })]
    case 'none':
      return tool === 'select' && selection.length > 0 ? [edit({ type: 'select', ids: [] })] : []
  }
}

function finish(ctx: GestureContext, g: Gesture, p: Pointer): Effect[] {
  const { circuit, selection } = ctx.editor
  switch (g.kind) {
    case 'press': return click(ctx, g, p)
    case 'wire':
      if (!nodeById(circuit, g.src) || (g.drop && !nodeById(circuit, g.drop.id))) return []
      if (g.drop) {
        return [edit({ type: 'connect', src: g.src, srcPort: g.srcPort, dst: g.drop.id, dstPort: g.drop.port })]
      }
      return g.left ? [edit({ type: 'say', text: '다른 부품 위에서 놓아야 이어져요' })] : []
    case 'move': {
      // 끄는 동안 되돌리기로 노드가 사라지거나 다른 칸으로 갔으면 끈 거리는 뜻이 없다
      const same = g.held.every((h) => {
        const n = nodeById(circuit, h.id)
        return n?.gx === h.gx && n.gy === h.gy
      })
      return same ? [edit({ type: 'move', ids: g.ids, dx: g.dx, dy: g.dy })] : []
    }
    case 'marquee': {
      const inside = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b)
      const ids = circuit.nodes.filter((n) => {
        const c = center(n)
        return inside(c.x, g.from.x, g.to.x) && inside(c.y, g.from.y, g.to.y)
      }).map((n) => n.id)
      return [edit({ type: 'select', ids: g.extend ? [...new Set([...selection, ...ids])] : ids })]
    }
    case 'erase': return g.rubbing ? [] : eraseTap(ctx, g.at, true, g.stroke)
    default: return []
  }
}

export function pointerUp(hand: Hand, ctx: GestureContext, p: Pointer): Outcome {
  if (!hand.points.some((x) => x.id === p.id)) return { hand, effects: [] }
  const points = hand.points.filter((x) => x.id !== p.id)
  const gesture: Gesture = { kind: points.length > 0 ? 'spent' : 'idle' }
  return { hand: { ...hand, gesture, points }, effects: finish(ctx, hand.gesture, p) }
}

/** 브라우저가 동작을 가져갔거나 Esc 를 눌렀다. 하던 일을 버린다. */
export function pointerCancel(hand: Hand, id: number | null): Hand {
  const points = id === null ? hand.points : hand.points.filter((x) => x.id !== id)
  return { ...hand, points, gesture: { kind: points.length > 0 ? 'spent' : 'idle' } }
}
