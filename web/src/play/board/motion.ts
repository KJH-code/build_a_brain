import type { Circuit } from '../../core/types.ts'
import {
  type Hush, type Rail, changeOf, drawnAt, firesAt, flinch, forceAt, hushedAt, pinchAt, poseOf, railAt, railOf, ringAt,
  ripple, settleAt, travel, twangAt,
} from '../logic/feel.ts'
import { type Pt, R, center, portAt } from '../logic/geometry.ts'
import { type Playhead, STILL } from '../logic/playhead.ts'
import { type Recording, activeWires } from '../logic/recording.ts'
import { type WireShape, wireKey } from '../logic/wires.ts'
import s from './board.module.css'

interface Layers {
  /** React 가 그린 층. 아이의 순서가 회로의 선과 노드 순서와 같다 */
  wires: SVGGElement
  nodes: SVGGElement
  live: SVGGElement
  /** 여기서만 채우는 빈 층 */
  leaving: SVGGElement
  rings: SVGGElement
  spikes: SVGGElement
}

interface Scene { circuit: Circuit; shapes: readonly WireShape[]; rec: Recording; size: number }

/** 손에 답하는 움직임의 길이 (ms). 모두 0.3초 안에 끝난다 */
const POP_MS = 250
const LINK_MS = 300
/** 여럿이 차례로 튈 때 하나가 튀는 길이 */
const MANY_MS = 190
const TWANG_MS = 240
const LEAVE_MS = 170
/** 신호가 이보다 많이 다니면 선은 출렁이지 않는다. 어차피 눈에 띄지 않고 느려지기만 한다 */
const RIPPLES = 16
/** 새 선이 닿은 부품이 눌리기 시작하는 때 */
const PRESS_AT = 100

const POP: Keyframe[] = [
  { transform: 'scale(0.35)', easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
  { transform: 'scale(1.2)', offset: 0.45, easing: 'ease-in-out' },
  { transform: 'scale(0.95)', offset: 0.74, easing: 'ease-in-out' },
  { transform: 'scale(1)' },
]
const PRESS: Keyframe[] = [
  { transform: 'scale(1)', easing: 'ease-out' },
  { transform: 'scale(0.86)', offset: 0.3, easing: 'ease-in-out' },
  { transform: 'scale(1.06)', offset: 0.68, easing: 'ease-in-out' },
  { transform: 'scale(1)' },
]
const LEAVE: Keyframe[] = [
  { transform: 'scale(1)', easing: 'ease-out' },
  { transform: 'scale(1.08)', offset: 0.25, easing: 'ease-in' },
  { transform: 'scale(0)' },
]

const make = <K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] => (
  document.createElementNS('http://www.w3.org/2000/svg', name)
)
// 프레임마다 수백 번 불린다. toFixed 는 느리다
const n1 = (v: number) => String(Math.round(v * 10) / 10)
const n3 = (v: number) => String(Math.round(v * 1000) / 1000)

/** 점들을 부드럽게 잇는다 */
function smooth(points: readonly Pt[]): string {
  let d = `M${n1(points[0].x)} ${n1(points[0].y)}`
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    d += `Q${n1(a.x)} ${n1(a.y)} ${n1((a.x + b.x) / 2)} ${n1((a.y + b.y) / 2)}`
  }
  const end = points[points.length - 1]
  return `${d}L${n1(end.x)} ${n1(end.y)}`
}

/** 뒤로 갈수록 가늘어지는 꼬리 */
function tailPath(points: readonly Pt[], sides: readonly Pt[], half: number): string {
  const last = points.length - 1
  const edge = (sign: 1 | -1) => points.map((p, i) => {
    const w = half * (i / last) * sign
    return `${n1(p.x + sides[i].x * w)} ${n1(p.y + sides[i].y * w)}`
  })
  return `M${edge(1).join('L')}L${edge(-1).reverse().join('L')}Z`
}

/** 앞뒤로 늘어난 점. 꼬리와 같은 쪽으로 돌아야 겹친 자리에 구멍이 나지 않는다 */
function dotPath({ x, y }: Pt, side: Pt, long: number, wide: number): string {
  const [dx, dy] = [-side.y * long, side.x * long]
  const arc = `A${n1(long)} ${n1(wide)} ${n1(degrees(side))} 1 1 `
  return `M${n1(x - dx)} ${n1(y - dy)}${arc}${n1(x + dx)} ${n1(y + dy)}${arc}${n1(x - dx)} ${n1(y - dy)}Z`
}
const UP: Pt = { x: 0, y: -1 }
const circlePath = (c: Pt, r: number) => dotPath(c, UP, r, r)

const degrees = (side: Pt) => (Math.atan2(side.x, -side.y) * 180) / Math.PI

interface Touch { kind: 'draw' | 'twang'; from: number }

/**
 * 손맛을 넣은 판의 움직임. 프레임마다 요소를 직접 옮기고 React 는 거치지 않는다.
 * 재생에 맞춘 것은 재생 커서의 함수고, 멈춰 있으면 손맛이 없는 판과 똑같이 보인다.
 */
export class Motion {
  private readonly layers: Layers
  private readonly playhead: Playhead
  private scene: Scene | null = null
  private rails: (Rail | null)[] = []
  private keys: string[] = []
  /** 사라진 뒤에도 마지막 모습을 베낄 수 있게 요소를 기억한다 */
  private wireEls = new Map<string, Element>()
  private nodeEls = new Map<number, Element>()
  private readonly touches = new Map<string, Touch>()
  /** 제 모양에서 벗어나 있는 선 */
  private readonly bent = new Set<Element>()
  private readonly poses = new Map<Element, string>()
  private readonly bodies: { body: Element; live: Element }[] = []
  // 같은 모양은 몇 개든 한 획에 담는다. 요소가 수십 개면 배치와 칠하기가 느려진다
  private readonly spikes: SVGPathElement
  private readonly stops: SVGPathElement
  private readonly rings: SVGPathElement
  private readonly pinches: SVGPathElement
  private shownTick = NaN
  private active: number[] = []
  private fired: boolean[] = []
  private next: boolean[] = []
  private hushes: (Hush & { at: Pt })[] = []
  private request = 0

  constructor(layers: Layers, playhead: Playhead) {
    this.layers = layers
    this.playhead = playhead
    const add = (layer: SVGGElement, name: string) => {
      const path = make('path')
      path.setAttribute('class', name)
      layer.append(path)
      return path
    }
    this.rings = add(layers.rings, s.burstRing)
    this.pinches = add(layers.rings, s.pinch)
    this.spikes = add(layers.spikes, s.spike)
    this.stops = add(layers.spikes, s.spikeStop)
  }

  /** 새로 그려진 회로를 받는다. 앞 회로와 달라진 것이 손에 답한다. 처음 받은 회로는 조용히 놓인다 */
  show(scene: Scene): void {
    const before = this.scene
    const { circuit, shapes } = scene
    this.scene = scene
    this.shownTick = NaN
    if (before?.circuit !== circuit) {
      const oldWires = this.wireEls
      const oldNodes = this.nodeEls
      this.keys = circuit.wires.map(wireKey)
      this.wireEls = new Map(this.keys.map((key, i) => [key, this.layers.wires.children[i]]))
      this.nodeEls = new Map(circuit.nodes.map((n, i) => [n.id, this.layers.nodes.children[i]]))
      this.bodies.length = 0
      circuit.nodes.forEach((_, i) => this.bodies.push({
        body: this.layers.nodes.children[i].firstElementChild!, live: this.layers.live.children[i].firstElementChild!,
      }))
      if (before) this.answer(before, scene, oldWires, oldNodes)
    }
    if (before?.shapes !== shapes) {
      this.rails = shapes.map(() => null)
      // React 는 바뀌지 않은 선을 다시 쓰지 않으니 휘어 있던 선은 여기서 편다
      this.keys.forEach((_, i) => this.straighten(i))
      this.bent.clear()
      for (const el of this.poses.keys()) if (!el.isConnected) this.poses.delete(el)
    }
    this.paint()
  }

  readonly paint = (): void => {
    if (!this.scene) return
    this.read(this.scene)
    this.paintNodes(this.scene)
    this.paintWires(this.scene)
    this.paintSpikes(this.scene)
  }

  dispose(): void {
    cancelAnimationFrame(this.request)
    this.touches.clear()
    this.keys.forEach((_, i) => this.straighten(i))
    this.poses.forEach((_, el) => el.removeAttribute('transform'))
    for (const layer of [this.layers.nodes, this.layers.leaving]) {
      layer.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    }
    for (const layer of [this.layers.leaving, this.layers.rings, this.layers.spikes]) layer.replaceChildren()
  }

  private rail(i: number): Rail {
    return (this.rails[i] ??= railOf(this.scene!.shapes[i].curve))
  }

  // ---------- 손에 답하기 ----------

  private answer(before: Scene, { circuit }: Scene, oldWires: Map<string, Element>, oldNodes: Map<number, Element>): void {
    const change = changeOf(before.circuit, circuit)
    const now = performance.now()
    const born = new Set(change.born)
    // 한꺼번에 붙인 것은 왼쪽부터 차례로 튄다. 모두 합쳐도 0.3초 안이다
    const order = change.born.length > 3 ? circuit.nodes.filter((n) => born.has(n.id)).sort((a, b) => a.gx - b.gx || a.gy - b.gy) : []
    const rank = new Map(order.map((n, i) => [n.id, i / (order.length - 1)]))
    for (const id of change.born) {
      const late = rank.get(id)
      const when: KeyframeAnimationOptions = late === undefined ? { duration: POP_MS }
        : { duration: MANY_MS, delay: late * (LINK_MS - MANY_MS), fill: 'backwards' }
      this.body(id)?.animate(POP, when)
      // 씨앗의 숫자는 몸통이 다 커질 무렵 나타난다
      this.nodeEls.get(id)?.children[1]?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], when)
    }
    for (const key of change.linked) this.touches.set(key, { kind: 'draw', from: now })
    for (const key of change.flipped) this.touches.set(key, { kind: 'twang', from: now })
    const linked = new Set(change.linked)
    const reached = new Set(circuit.wires.filter((w) => linked.has(wireKey(w))).map((w) => w.dst))
    for (const id of reached) {
      if (!born.has(id)) this.body(id)?.animate(PRESS, { duration: LINK_MS - PRESS_AT, delay: PRESS_AT })
    }

    for (const key of change.cut) {
      this.touches.delete(key)
      const i = before.circuit.wires.findIndex((w) => wireKey(w) === key)
      this.leaveWire(oldWires.get(key), railOf(before.shapes[i].curve).length)
    }
    for (const id of change.gone) this.leaveNode(oldNodes.get(id))
    if (this.touches.size > 0 && this.request === 0) this.request = requestAnimationFrame(this.tremble)
  }

  private body(id: number): Element | null {
    return this.nodeEls.get(id)?.firstElementChild ?? null
  }

  /** 사라지는 그림. 시험이나 조작이 진짜 부품으로 알지 않게 표식을 모두 뗀다 */
  private ghost(el: Element | undefined): Element | null {
    if (!el) return null
    const copy = el.cloneNode(true) as Element
    for (const part of [copy, ...copy.querySelectorAll('*')]) {
      for (const name of part.getAttributeNames()) if (name.startsWith('data-')) part.removeAttribute(name)
    }
    this.layers.leaving.append(copy)
    return copy
  }

  private leaveNode(el: Element | undefined): void {
    const copy = this.ghost(el)
    if (!copy) return
    copy.firstElementChild!.animate(LEAVE, { duration: LEAVE_MS, fill: 'forwards' }).onfinish = () => copy.remove()
    // 이름은 오므라들지 않고 먼저 사라진다
    copy.children[1]?.remove()
  }

  /** 양 끝에서 가운데로 오므라든다 */
  private leaveWire(el: Element | undefined, length: number): void {
    const copy = this.ghost(el)
    if (!copy) return
    const [line, end] = copy.children
    line.removeAttribute('stroke-dasharray')
    end.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS * 0.4, fill: 'forwards' })
    line.animate([
      { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0 },
      { strokeDasharray: `0 ${length}`, strokeDashoffset: -length / 2 },
    ], { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' }).onfinish = () => copy.remove()
  }

  /** 떨리는 선이 있는 동안만 스스로 도는 고리 */
  private readonly tremble = (now: number): void => {
    for (const [key, { kind, from }] of this.touches) {
      if (now - from >= (kind === 'draw' ? LINK_MS : TWANG_MS)) this.touches.delete(key)
    }
    if (this.scene) {
      this.read(this.scene)
      this.paintWires(this.scene)
      this.paintSpikes(this.scene)
    }
    this.request = this.touches.size > 0 ? requestAnimationFrame(this.tremble) : 0
  }

  // ---------- 재생 ----------

  /** 틱이 바뀌었을 때만 기록을 읽는다 */
  private read({ circuit, rec, shapes }: Scene): void {
    const { tick } = this.playhead
    if (this.shownTick === tick) return
    this.shownTick = tick
    this.active = activeWires(rec, circuit, tick)
    this.fired = circuit.nodes.map((n) => firesAt(rec, n, tick))
    this.next = circuit.nodes.map((n) => firesAt(rec, n, tick + 1))
    this.hushes = hushedAt(rec, circuit, tick).map(({ node, port }) => {
      // 지연선과 기억은 선이 닿는 단자에서 꺼진다. 그 자리는 닿는 선의 방향과 상관없이 하나다
      const wire = node.kind === 'delay' ? circuit.wires.findIndex((w) => w.dst === node.id) : -1
      return { node, port, at: wire < 0 ? portAt(node, port, false) : shapes[wire].curve.p3 }
    })
  }

  private paintNodes({ circuit }: Scene): void {
    const { playing, phase, rate } = this.playhead
    const force = forceAt(rate)
    const ring = playing ? ringAt(phase) : null
    let rings = ''
    circuit.nodes.forEach((n, i) => {
      const { body, live } = this.bodies[i]
      const fired = playing && this.fired[i]
      const next = playing && this.next[i]
      if (!fired && !next) {
        this.pose(body, 0, 1, 1)
        this.pose(live, 0, 1, 1)
        return
      }
      const { x, sx, sy, dot } = poseOf(n.kind, fired, next, phase, force)
      this.pose(body, x, sx, sy)
      this.pose(live, x, sx * dot, sy * dot)
      if (!ring || !fired || (n.kind !== 'neuron' && n.kind !== 'tonic' && n.kind !== 'input')) return
      rings += circlePath(center(n), R + 6 + 24 * ring.reach * force)
    })
    this.trace(this.rings, rings)
    if (rings) this.rings.setAttribute('stroke-width', n1(4.5 * ring!.fade * force))
    this.paintHushes(circuit, force)
  }

  /** 억제에 눌린 자리: 파란 고리가 조여들고 몸통이 움츠린다 */
  private paintHushes(circuit: Circuit, force: number): void {
    const { playing, phase } = this.playhead
    const pinch = playing && this.hushes.length > 0 ? pinchAt(phase) : null
    if (pinch) {
      const k = 1 - 0.14 * flinch(phase) * force
      for (const { node } of this.hushes) {
        const i = circuit.nodes.indexOf(node)
        if (!this.next[i] && (node.kind === 'neuron' || node.kind === 'output')) this.pose(this.bodies[i].body, 0, k, k)
      }
      this.pinches.setAttribute('stroke-width', n1(4 * pinch.fade))
    }
    this.trace(this.pinches, pinch ? this.hushes.map(({ at }) => circlePath(at, 6 + (R - 2) * pinch.size)).join('') : '')
  }

  /** 빈 획은 다시 쓰지 않는다 */
  private trace(path: SVGPathElement, d: string): void {
    if (d || path.getAttribute('d')) path.setAttribute('d', d)
  }

  private pose(el: Element, x: number, sx: number, sy: number): void {
    const still = Math.abs(x) < 0.05 && Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001
    const text = still ? '' : `translate(${n1(x)} 0) scale(${n3(sx)} ${n3(sy)})`
    if ((this.poses.get(el) ?? '') === text) return
    if (still) {
      el.removeAttribute('transform')
      this.poses.delete(el)
    } else {
      el.setAttribute('transform', text)
      this.poses.set(el, text)
    }
  }

  private straighten(i: number): void {
    const el = this.layers.wires.children[i]
    if (!el || !this.bent.delete(el)) return
    const { path, curve, angle } = this.scene!.shapes[i]
    const [line, end] = el.children
    line.setAttribute('d', path)
    line.removeAttribute('stroke-dasharray')
    end.setAttribute('transform', `translate(${curve.p3.x} ${curve.p3.y}) rotate(${angle})`)
  }

  private paintWires({ shapes }: Scene): void {
    const { playing } = this.playhead
    const still = !playing || this.active.length === 0 || this.active.length > RIPPLES
    if (still && this.touches.size === 0 && this.bent.size === 0) return
    const carrying = new Set(playing && this.active.length <= RIPPLES ? this.active : [])
    const pos = travel(this.playhead.phase)
    const force = forceAt(this.playhead.rate)
    const now = performance.now()
    this.keys.forEach((key, i) => {
      const touch = this.touches.get(key)
      if (!touch && !carrying.has(i)) return this.straighten(i)
      const rail = this.rail(i)
      const { length } = rail
      const [line, end] = this.layers.wires.children[i].children
      const spent = touch ? (now - touch.from) / (touch.kind === 'draw' ? LINK_MS : TWANG_MS) : 1
      const swing = touch ? (touch.kind === 'draw' ? settleAt(spent) : twangAt(spent)) * Math.min(9, length * 0.09) : 0
      const spot = carrying.has(i) ? railAt(rail, pos).along : null
      const points = rail.points.map((p, k) => {
        const rise = swing * Math.sin((Math.PI * rail.along[k]) / length)
          + (spot === null ? 0 : ripple(rail.along[k] - spot, pos, length) * force)
        return { x: p.x + rail.sides[k].x * rise, y: p.y + rail.sides[k].y * rise }
      })
      this.bent.add(this.layers.wires.children[i])
      line.setAttribute('d', smooth(points))
      const drawn = touch?.kind === 'draw' ? drawnAt(spent) : 1
      if (drawn < 1) {
        // 그어지는 동안에는 끝 모양이 선의 앞머리에 붙어 간다
        const tip = railAt(rail, drawn)
        line.setAttribute('stroke-dasharray', `${n1(tip.along)} ${n1(length * 2)}`)
        end.setAttribute('transform', `translate(${n1(tip.at.x)} ${n1(tip.at.y)}) rotate(${n1(degrees(tip.side))})`)
      } else {
        line.removeAttribute('stroke-dasharray')
        const { curve, angle } = shapes[i]
        end.setAttribute('transform', `translate(${curve.p3.x} ${curve.p3.y}) rotate(${angle})`)
      }
    })
  }

  private paintSpikes({ circuit, size }: Scene): void {
    const { playing, phase } = this.playhead
    const force = forceAt(this.playhead.rate)
    const pos = playing ? travel(phase) : STILL
    const rippling = playing && this.active.length <= RIPPLES
    const bends = rippling ? 6 : 2
    const stretch = playing ? 1.4 : 1
    let full = ''
    let hollow = ''
    for (const wire of this.active) {
      const rail = this.rail(wire)
      const { at, side, along } = railAt(rail, pos)
      const rise = rippling ? ripple(0, pos, rail.length) * force : 0
      const stop = circuit.wires[wire].w === -1
      const head = dotPath({ x: at.x + side.x * rise, y: at.y + side.y * rise }, side, size * stretch, size / Math.sqrt(stretch))
      // 막는 신호는 속이 빈 점이다
      if (stop) hollow += head
      else full += head
      // 꼬리는 출발점을 넘어가지 않는다
      const long = Math.min(along, size * 6)
      if (!playing || long < size) continue
      const back = Math.max(0, pos - long / rail.length)
      const spots = Array.from({ length: bends + 1 }, (_, k) => railAt(rail, back + ((pos - back) * k) / bends))
      const points = spots.map((spot) => {
        if (!rippling) return spot.at
        const lift = ripple(spot.along - along, pos, rail.length) * force
        return { x: spot.at.x + spot.side.x * lift, y: spot.at.y + spot.side.y * lift }
      })
      full += tailPath(points, spots.map((spot) => spot.side), size * (stop ? 0.5 : 0.85))
    }
    const pinch = playing && this.hushes.length > 0 ? pinchAt(phase) : null
    // 지워지는 흥분은 고리 안에서 졸아든다
    if (pinch && pinch.size > 0.1) for (const { at } of this.hushes) full += circlePath(at, 8 * pinch.size)
    this.trace(this.spikes, full)
    this.trace(this.stops, hollow)
  }
}
