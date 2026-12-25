import { describe, expect, it } from 'vitest'
import { addNode, connect, emptyCircuit, removeNodes, toggleWire } from '../../core/circuit.ts'
import { expand } from '../../core/expand.ts'
import { runTrace } from '../../core/trace.ts'
import type { Circuit, NodeKind } from '../../core/types.ts'
import { findLevel } from '../../levels/index.ts'
import {
  TOP_STEP, burst, changeOf, changeSound, drawnAt, firesAt, flinch, forceAt, hushedAt, notesAt, pinchAt, poseOf, railAt, railOf, ringAt, ripple,
  settleAt, stepOf, swell, travel, twangAt,
} from './feel.ts'
import { Playhead, SPEEDS } from './playhead.ts'
import { traceRecording } from './recording.ts'
import { routeWires } from './wires.ts'

const KINDS: NodeKind[] = ['neuron', 'tonic', 'input', 'output', 'delay', 'memory']
const PHASES = [...Array.from({ length: 101 }, (_, i) => i / 100), -1, 2, NaN, Infinity]

describe('발화의 크기', () => {
  it('어떤 위상과 속도에서도 유한하고, 뒤집히거나 터무니없이 크지 않다', () => {
    for (const kind of KINDS) {
      for (const phase of PHASES) {
        for (const speed of SPEEDS) {
          for (const [fired, next] of [[true, true], [true, false], [false, true], [false, false]]) {
            const pose = poseOf(kind, fired, next, phase, forceAt(speed))
            expect(pose).toEqual(poseOf(kind, fired, next, phase, forceAt(speed)))
            expect(Object.values(pose).every(Number.isFinite)).toBe(true)
            for (const k of [pose.sx, pose.sy, pose.dot]) {
              expect(k).toBeGreaterThan(0.5)
              expect(k).toBeLessThan(1.7)
            }
          }
        }
      }
    }
  })

  it('발화와 상관없는 노드는 가만히 있다', () => {
    for (const kind of KINDS) expect(poseOf(kind, false, false, 0.9)).toEqual({ x: 0, sx: 1, sy: 1, dot: 1 })
  })

  it('다가올수록 부풀고, 틱이 바뀌면 거기서 더 커졌다가 돌아온다', () => {
    const before = [0, 0.35, 0.6, 0.8, 1].map(swell)
    expect(before).toEqual([...before].sort((a, b) => a - b))
    expect([before[0], before[4]]).toEqual([0, 1])
    const size = (fired: boolean, phase: number) => poseOf('neuron', fired, !fired, phase).sx
    expect(size(true, 0)).toBeGreaterThanOrEqual(size(false, 1))
    expect(size(true, 0.1)).toBeGreaterThan(size(true, 0) + 0.1)
    expect(Math.abs(burst(1))).toBeLessThan(0.03)
  })

  it('근육은 짧고 굵게 수축한다', () => {
    const { sx, sy } = poseOf('output', true, false, 0.1)
    expect(sx).toBeGreaterThan(1.2)
    expect(sy).toBeLessThan(0.8)
  })

  it('고리는 퍼지며 옅어지고 틱이 끝나기 전에 사라진다', () => {
    expect(ringAt(0)).toEqual({ reach: 0, fade: 1 })
    expect(ringAt(0.3)!.reach).toBeGreaterThan(0.5)
    expect(ringAt(0.6)).toBeNull()
    expect(ringAt(1)).toBeNull()
  })
})

describe('선의 움직임', () => {
  it('떨림은 0에서 시작해 0으로 끝난다', () => {
    for (const f of [twangAt, settleAt]) {
      expect(f(0)).toBeCloseTo(0)
      expect(f(1)).toBeCloseTo(0)
      expect(PHASES.every((t) => Math.abs(f(t)) <= 1)).toBe(true)
    }
    expect([drawnAt(0), drawnAt(1)]).toEqual([0, 1])
    expect([travel(0), travel(1)]).toEqual([0, 1])
  })

  it('선의 양 끝은 신호가 지나가도 그대로다', () => {
    expect(ripple(0, 0, 200)).toBeCloseTo(0)
    expect(ripple(0, 1, 200)).toBeCloseTo(0)
    expect(ripple(0, 0.5, 200)).toBeGreaterThan(3)
    expect(ripple(0, 0.5, 26)).toBeLessThan(2)
  })

  it('레일의 끝은 곡선의 끝이다', () => {
    for (const { curve } of routeWires(findLevel('5-5')!.reference)) {
      const rail = railOf(curve)
      expect(railAt(rail, 0).at).toEqual(curve.p0)
      expect(railAt(rail, 1).at.x).toBeCloseTo(curve.p3.x)
      expect(railAt(rail, 1).along).toBeCloseTo(rail.length)
      expect(rail.sides.every((p) => Math.abs(Math.hypot(p.x, p.y) - 1) < 1e-9)).toBe(true)
    }
  })
})

describe('음높이', () => {
  const at = (gx: number, gy: number) => stepOf({ kind: 'neuron', gx, gy }, 8, 3)
  it('왼쪽 아래가 가장 낮고 오른쪽 위가 가장 높다', () => {
    expect([at(0, 2), at(7, 0)]).toEqual([0, TOP_STEP])
    const along = [0, 2, 4, 6].map((x) => at(x, 1))
    expect(along).toEqual([...new Set(along)].sort((a, b) => a - b))
    expect(at(3, 0)).toBeGreaterThan(at(3, 2))
  })
  it('한 줄짜리 판과 판 밖에서도 범위 안의 정수다', () => {
    for (const step of [stepOf({ kind: 'input', gx: 0, gy: 0 }, 1, 1), stepOf({ kind: 'memory', gx: 40, gy: -3 }, 8, 3)]) {
      expect(Number.isInteger(step) && step >= 0 && step <= TOP_STEP).toBe(true)
    }
  })
})

/** 입력 하나가 한 줄로 놓인 뉴런 n개를 함께 울리고, 뉴런마다 출력 하나로 이어진다 */
function fan(n: number): Circuit {
  let c = emptyCircuit()
  const put = (kind: NodeKind, gx: number, gy: number) => {
    const added = addNode(c, { kind, gx, gy, seed: 0, label: '', locked: false }, 8, 3)!
    c = added.circuit
    return c.nodes.at(-1)!.id
  }
  const input = put('input', 0, 0)
  const output = put('output', 7, 2)
  for (let x = 0; x < n; x++) {
    const id = put('neuron', x, 1)
    c = connect(c, input, 'out', id, 'in')!
    c = connect(c, id, 'out', output, 'in')!
  }
  return c
}

function recordOf(c: Circuit) {
  const expanded = expand(c)
  return traceRecording(expanded, runTrace(expanded.net, { [c.nodes[0].label]: [1] }, 6), 0)
}

describe('한 틱의 소리', () => {
  const circuit = fan(6)
  const rec = recordOf(circuit)
  const tick = [0, 1, 2, 3, 4].find((t) => firesAt(rec, circuit.nodes[2], t))!
  const notes = (over: Partial<Pick<Playhead, 'tick' | 'rate' | 'cause'>>, c = circuit, r = rec) => (
    notesAt(r, c, 8, 3, { tick, rate: 1, cause: 'play', ...over })
  )

  it('셋까지만 내고, 가장 낮은 것과 높은 것이 들어 있다', () => {
    const all = circuit.nodes.filter((n) => n.kind === 'neuron').map((n) => stepOf(n, 8, 3))
    expect(notes({})).toHaveLength(3)
    expect(notes({})[0]).toBe(Math.min(...all))
    expect(notes({})[2]).toBe(Math.max(...all))
    expect(notes({ cause: 'step' })).toEqual(notes({}))
  })
  it('4배속까지는 셋, 더 빠르면 하나', () => {
    expect([1, 2, 4, 8, 16].map((rate) => notes({ rate }).length)).toEqual([3, 3, 3, 1, 1])
  })
  it('건너뛰거나 시작 상태거나 기록 밖이면 없다', () => {
    expect(notes({ cause: 'seek' })).toEqual([])
    expect(notes({ tick: -1 })).toEqual([])
    expect(notes({ tick: 99 })).toEqual([])
  })
  it('출력이 받은 틱에는 여기서 소리를 내지 않는다', () => {
    expect(firesAt(rec, circuit.nodes[1], tick + 1)).toBe(true)
    expect(notes({ tick: tick + 1 })).toEqual([])
  })
  it('빈 회로에서도 조용하다', () => {
    expect(notes({}, emptyCircuit(), recordOf(fan(1)))).toEqual([])
  })
})

describe('억제가 흥분을 지우는 순간', () => {
  /** 입력 둘이 뉴런 하나로 가고, 둘째는 막는다 */
  const run = (go: number[], stop: number[], extra = false) => {
    let c = emptyCircuit()
    const put = (kind: NodeKind, gx: number, gy: number, label = '') => {
      c = addNode(c, { kind, gx, gy, seed: 0, label, locked: false }, 8, 3)!.circuit
      return c.nodes.at(-1)!.id
    }
    const [a, b, n] = [put('input', 0, 0, 'a'), put('input', 0, 2, 'b'), put('neuron', 2, 1)]
    c = connect(connect(c, a, 'out', n, 'in')!, b, 'out', n, 'in')!
    c = toggleWire(c, 1)
    if (extra) {
      const more = put('neuron', 1, 0)
      c = connect(connect(c, a, 'out', more, 'in')!, more, 'out', n, 'in')!
    }
    const expanded = expand(c)
    const rec = traceRecording(expanded, runTrace(expanded.net, { a: go, b: stop }, 9), 0)
    return Array.from({ length: 12 }, (_, t) => t - 1).filter((t) => hushedAt(rec, c, t).some(({ node }) => node.id === n))
  }

  it('흥분과 억제가 같은 틱에 닿아 지워진 때만이다', () => {
    expect(run([2], [2])).toEqual([3])
    expect(run([2], [])).toEqual([])
    // 지울 것이 없었다
    expect(run([], [2])).toEqual([])
    expect(run([2], [4])).toEqual([])
  })
  it('빈 회로와 기록 밖에서는 없다', () => {
    const c = fan(1)
    for (const t of [-1, 99]) expect(hushedAt(recordOf(c), c, t)).toEqual([])
    expect(hushedAt(recordOf(c), emptyCircuit(), 2)).toEqual([])
  })
  it('해답들에서 실제로 보이고, 발화한 자리와 겹치지 않는다', () => {
    const level = findLevel('2-3')!
    const expanded = expand(level.reference)
    const seen = level.cases.flatMap(({ inputs }) => {
      const rec = traceRecording(expanded, runTrace(expanded.net, inputs, level.end), level.settle)
      return Array.from({ length: level.end + 1 }, (_, t) => hushedAt(rec, level.reference, t).map((h) => firesAt(rec, h.node, t))).flat()
    })
    expect(seen.length).toBeGreaterThan(0)
    expect(seen).not.toContain(true)
  })
  it('조여드는 고리는 작아지기만 하고 틱이 끝나기 전에 사라진다', () => {
    expect(pinchAt(0)).toEqual({ size: 1, fade: 1 })
    const sizes = [0, 0.2, 0.4, 0.6].map((p) => pinchAt(p)!.size)
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
    expect(pinchAt(0.7)).toBeNull()
    expect(PHASES.every((p) => flinch(p) >= 0 && flinch(p) <= 1)).toBe(true)
    expect(flinch(1)).toBe(0)
  })
})

describe('커서가 온 까닭', () => {
  it('재생과 한 틱 앞으로만 건너뛰기와 구분된다', () => {
    const p = new Playhead({ first: -1, last: 9 })
    expect(p.cause).toBe('seek')
    p.step(1)
    expect([p.tick, p.cause]).toEqual([0, 'step'])
    p.step(-1)
    expect(p.cause).toBe('seek')
    p.play()
    p.frame(200)
    p.frame(200)
    expect([p.tick, p.cause]).toEqual([0, 'play'])
    p.seek(5)
    expect(p.cause).toBe('seek')
    p.play()
    p.frame(250)
    p.replay()
    expect([p.tick, p.cause]).toEqual([-1, 'seek'])
  })
})

describe('고친 것', () => {
  const one = fan(1)
  it('생긴 것, 사라진 것, 바뀐 선을 가려낸다', () => {
    const two = fan(2)
    expect(changeOf(one, one)).toEqual({ born: [], gone: [], linked: [], cut: [], flipped: [] })
    expect(changeOf(one, two)).toMatchObject({ born: [4], gone: [], linked: ['1.out>4.in', '4.out>2.in'], cut: [] })
    expect(changeOf(two, removeNodes(two, [4]))).toMatchObject({ born: [], gone: [4], cut: ['1.out>4.in', '4.out>2.in'] })
    expect(changeOf(one, toggleWire(one, 0)).flipped).toEqual(['1.out>3.in'])
  })
  it('한꺼번에 바뀌어도 소리는 하나다', () => {
    expect(changeSound(changeOf(one, one))).toBeNull()
    expect(changeSound(changeOf(one, fan(2)))).toBe('place')
    expect(changeSound(changeOf(fan(2), one))).toBe('erase')
    expect(changeSound(changeOf(one, toggleWire(one, 0)))).toBe('link')
    expect(changeSound(changeOf(one, { ...one, wires: [] }))).toBe('erase')
    expect(changeSound(changeOf({ ...one, wires: [] }, one))).toBe('link')
  })
})
