import {
  type PointerEvent, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react'
import type { EditorAction, EditorState } from '../logic/editor.ts'
import {
  type Effect, type GestureContext, type Hand, type Outcome, type Pointer, REST, placingAt, pointerCancel,
  pointerDown, pointerMove, pointerUp,
} from '../logic/gesture.ts'
import { cellOf } from '../logic/geometry.ts'
import { type Target, pick } from '../logic/pick.ts'
import type { Store } from '../logic/store.ts'
import { type Size, type View, clampView, fitView, toWorld, zoomAt } from '../logic/view.ts'
import { routeWires } from '../logic/wires.ts'
import { modalOpen } from '../modal.ts'

export interface Spot { gx: number; gy: number }

interface Options {
  store: Store<EditorState, EditorAction>
  editor: EditorState
  isLive(): boolean
  onFire(id: number): void
  /** 붙여넣을 자리. 마우스가 있는 칸이고, 없으면 보이는 곳의 가운데다 */
  spotRef: RefObject<Spot>
}

const sameTarget = (a: Target | null, b: Target | null) => JSON.stringify(a) === JSON.stringify(b)

/** 판의 크기, 확대 상태, 포인터 동작을 묶는다. 판단은 모두 logic/gesture.ts 가 한다. */
export function useHand({ store, editor, isLive, onFire, spotRef }: Options) {
  const svg = useRef<SVGSVGElement>(null)
  const { cols, rows } = editor.config
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  /** null 이면 판 전체가 보이게 맞춘 상태 */
  const [custom, setCustom] = useState<View | null>(null)
  const [hand, setHand] = useState<Hand>(REST)
  const [hover, setHover] = useState<Target | null>(null)

  const view = useMemo(
    () => (custom ? clampView(custom, size, cols, rows) : fitView(size, cols, rows)),
    [custom, size, cols, rows],
  )
  // 이벤트가 다시 그리기보다 빨리 와도 늘 최신 값을 읽는다
  const now = useRef({ hand, view, size })
  useLayoutEffect(() => { now.current = { ...now.current, view, size } }, [view, size])

  useLayoutEffect(() => {
    const el = svg.current!
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const showView = useCallback((next: View | null) => {
    if (next) now.current.view = next
    setCustom(next)
  }, [])

  const middle = useCallback(() => {
    const { view: v, size: z } = now.current
    const cell = cellOf(toWorld(v, { x: z.w / 2, y: z.h / 2 }))
    return { gx: Math.min(cols - 1, Math.max(0, cell.gx)), gy: Math.min(rows - 1, Math.max(0, cell.gy)) }
  }, [cols, rows])
  useEffect(() => { spotRef.current = middle() }, [view, middle, spotRef])

  const zoom = useCallback((factor: number, at?: { x: number; y: number }) => {
    const { view: v, size: z } = now.current
    showView(zoomAt(v, at ?? { x: z.w / 2, y: z.h / 2 }, factor, z, cols, rows))
  }, [cols, rows, showView])

  // React 의 onWheel 은 passive 라 페이지가 함께 움직인다
  useEffect(() => {
    const el = svg.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const box = el.getBoundingClientRect()
      const lines = e.deltaMode === 1 ? 16 : 1
      const power = Math.max(-120, Math.min(120, e.deltaY * lines)) * (e.ctrlKey ? 0.01 : 0.002)
      zoom(Math.exp(-power), { x: e.clientX - box.left, y: e.clientY - box.top })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoom])

  const context = (): GestureContext => {
    const latest = store.get()
    // 화면이 아직 따라오지 않았어도 선 모양과 회로는 늘 한 짝이다
    return {
      editor: latest, shapes: routeWires(latest.circuit), view: now.current.view, size: now.current.size, live: isLive(),
    }
  }
  const run = (effect: Effect) => {
    if (effect.type === 'edit') store.dispatch(effect.action)
    else if (effect.type === 'view') showView(effect.view)
    else onFire(effect.id)
  }
  const setNow = (next: Hand) => {
    now.current.hand = next
    setHand(next)
  }
  const settle = (decide: () => Outcome) => {
    try {
      const { hand: next, effects } = decide()
      setNow(next)
      effects.forEach(run)
    } catch (error) {
      // 예외가 나도 눌린 손이 남아 다음 동작을 막지 않게 한다
      setNow(REST)
      throw error
    }
  }
  const read = (e: PointerEvent): Pointer => {
    const box = svg.current!.getBoundingClientRect()
    return {
      id: e.pointerId, at: { x: e.clientX - box.left, y: e.clientY - box.top }, touch: e.pointerType === 'touch',
      button: e.button, extend: e.shiftKey || e.ctrlKey || e.metaKey,
    }
  }
  const point = (p: Pointer) => {
    if (p.touch) return
    const ctx = context()
    const at = toWorld(ctx.view, p.at)
    const cell = cellOf(at)
    const inside = cell.gx >= 0 && cell.gy >= 0 && cell.gx < cols && cell.gy < rows
    if (inside) spotRef.current = cell
    const target = pick(ctx.editor.circuit, ctx.shapes, at, { scale: ctx.view.scale, touch: false, placing: placingAt(ctx) })
    setHover((old) => (sameTarget(old, target) ? old : target))
  }

  const handlers = {
    onPointerDown(e: PointerEvent<SVGSVGElement>) {
      e.currentTarget.setPointerCapture(e.pointerId)
      // 앞서 누른 버튼이나 이름 칸이 키 입력을 가로채지 않게 한다
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      const p = read(e)
      if (p.touch) setHover(null)
      settle(() => pointerDown(now.current.hand, context(), p))
    },
    onPointerMove(e: PointerEvent<SVGSVGElement>) {
      const p = read(e)
      if (now.current.hand.points.length > 0) settle(() => pointerMove(now.current.hand, context(), p))
      else point(p)
    },
    onPointerUp(e: PointerEvent<SVGSVGElement>) {
      const p = read(e)
      settle(() => pointerUp(now.current.hand, context(), p))
      point(p)
    },
    onPointerCancel(e: PointerEvent<SVGSVGElement>) {
      setNow(pointerCancel(now.current.hand, e.pointerId))
    },
    onPointerLeave() {
      setHover(null)
      spotRef.current = middle()
    },
    onContextMenu(e: { preventDefault(): void }) { e.preventDefault() },
  }

  // Esc: 하던 동작을 버린다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || modalOpen() || now.current.hand.gesture.kind === 'idle') return
      const next = pointerCancel(now.current.hand, null)
      now.current.hand = next
      setHand(next)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return { svg, size, view, gesture: hand.gesture, hover, handlers, zoom, fit: () => showView(null) }
}
